// LocAI v6.8.7.3 Desk Lab rework (D1–D3) — desk memory. Foundation only, so it compiles and runs in a test without a camera.
// LocAI Senses keeps, in memory only, what the marked work area of the desk looks like, and says when something on it
// appeared, was removed or changed. Mirrored line for line by scripts/tai-native/desk-memory.mjs (same constants, same
// order of arithmetic); tests/live-session/v6873-desk-memory.ts runs both on the same generated clips.
//
// How it sees (one brightness grid per analysed frame, DESK_W wide, cut into cells of DESK_CELL × DESK_CELL pixels):
//  • STRUCTURE, not colour. Each pixel's edge strength is its brightness step divided by the brightness around it, so a
//    lamp that dims, brightens or changes colour moves every number together and nothing "changes". A pixel differs from
//    the reference only when a strong edge stands where the other picture has none nearby (two thresholds, one pixel of
//    slack), in either direction: a new edge (`live`) or a vanished one (`ref`).
//  • The reference follows the desk wherever a cell is calm: not changed, not moving, no hand or forearm near.
//  • A light scene change (many cells' brightness jumps together) or a bumped camera (most of the cells that hold any
//    structure differ, in three or more separate places at once) relearns it all.
//  • SETTLE RULE: changed cells that touch each other, with no hand near them, not reaching in from the edge of the work
//    area, unchanged for DESK_SETTLE_MS, are one event. The event's region then becomes part of the reference.
// Nothing here is saved or sent anywhere; no picture leaves this object.
import Foundation

let DESK_W = 384
let DESK_CELL = 8
let DESK_T_HI = 0.2, DESK_T_LO = 0.1
let DESK_EDGE_FLOOR = 32.0
let DESK_CELL_MIN = 5
let DESK_EVENT_MIN_PIXELS = 14
let DESK_SMOOTH_MS = 80.0, DESK_REF_MS = 1500.0, DESK_CALM_MS = 300.0, DESK_SETTLE_MS = 500.0, DESK_HAND_LINGER_MS = 400.0, DESK_QUIET_ABSORB_MS = 8000.0
/// v6.8.8 D2, an object across the edge. Cause: the settle rule never made an event of a changed group touching the work
/// area's border (`!g.touchesBorder`), so that an arm reaching in is not an object; leftovers lying across the edge were
/// then learned into the reference (DESK_QUIET_ABSORB_MS), so an object across the edge never got an outline. Now a group
/// touching the border is an event (`edge`) once no hand has been in view for DESK_EDGE_QUIET_MS (a first value: twice
/// DESK_SETTLE_MS) and it is not moving. An arm reaching in has its hand in view, so it never is. Its outline is the part
/// inside the work area (the group's cells are work-area cells); the page draws it dashed. Leftovers are learned only
/// after this chance has passed (DESK_QUIET_ABSORB_MS is longer than DESK_EDGE_QUIET_MS + DESK_SETTLE_MS).
let DESK_EDGE_QUIET_MS = 2 * DESK_SETTLE_MS
let DESK_MOTION_BASE = 4.0, DESK_MOTION_SHARE = 0.04
let DESK_LIGHT_MS = 600.0, DESK_LIGHT_DEV = 0.12, DESK_LIGHT_SHARE = 0.4, DESK_SCENE_SHARE = 0.5, DESK_SCENE_GROUPS = 3, DESK_SCENE_MIN_CELLS = 12, DESK_RELEARN_CALM_MS = 500.0
let DESK_NOISE_WINDOW_MS = 10000.0, DESK_RECALIBRATE_RELEARNS = 3, DESK_RECALIBRATE_WITHIN_MS = 20000.0
let DESK_HAND_RADIUS_PALMS = 0.9, DESK_FOREARM_RADIUS_PALMS = 0.8, DESK_FOREARM_LENGTH_PALMS = 8.0

struct DeskPoint { var x: Double; var y: Double }
/// A capsule around a bone or a forearm, in grid pixels. `forearm`: it is the forearm (from the wrist `ax, ay` back,
/// DESK_FOREARM_LENGTH_PALMS palm lengths long): trimmed like the hand, but nothing is held by it (deskSideCut).
struct DeskZone { let ax: Double; let ay: Double; let bx: Double; let by: Double; let r: Double; var forearm: Bool = false }

// ── geometry (D1) ──
/// The 3×3 matrix (row-major) taking desk coordinates (u across, v from the near edge to the far edge, 0–1) to picture
/// points. `corners`: near-left, near-right, far-right, far-left. Nil when the four points are no proper quad.
func deskHomography(_ corners: [DeskPoint]) -> [Double]? {
    guard corners.count == 4 else { return nil }
    let p0 = corners[0], p1 = corners[1], p2 = corners[2], p3 = corners[3]
    let dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, sx = p0.x - p1.x + p2.x - p3.x
    let dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, sy = p0.y - p1.y + p2.y - p3.y
    let den = dx1 * dy2 - dx2 * dy1
    guard abs(den) > 1e-12 else { return nil }
    let g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den
    let m = [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y, g, h, 1]
    return m.allSatisfy { $0.isFinite } ? m : nil
}
func deskInvert3(_ m: [Double]) -> [Double]? {
    let a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], i = m[8]
    let A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C
    guard abs(det) > 1e-12 else { return nil }
    return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det]
}
func deskApply(_ m: [Double], _ x: Double, _ y: Double) -> DeskPoint {
    let w = m[6] * x + m[7] * y + m[8]
    return DeskPoint(x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w)
}

/// Convex hull (Andrew's monotone chain), returned in order around the shape.
func deskConvexHull(_ points: [DeskPoint]) -> [DeskPoint] {
    let p = points.sorted { $0.x != $1.x ? $0.x < $1.x : $0.y < $1.y }
    if p.count < 3 { return p }
    func cross(_ o: DeskPoint, _ a: DeskPoint, _ b: DeskPoint) -> Double { (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x) }
    var lower: [DeskPoint] = []
    for q in p { while lower.count >= 2 && cross(lower[lower.count - 2], lower[lower.count - 1], q) <= 0 { lower.removeLast() }; lower.append(q) }
    var upper: [DeskPoint] = []
    for q in p.reversed() { while upper.count >= 2 && cross(upper[upper.count - 2], upper[upper.count - 1], q) <= 0 { upper.removeLast() }; upper.append(q) }
    lower.removeLast(); upper.removeLast()
    return lower + upper
}
func deskInsideHull(_ hull: [DeskPoint], _ x: Double, _ y: Double) -> Bool {
    let n = hull.count
    if n < 3 { return false }
    var sign = 0
    for k in 0..<n {
        let a = hull[k], b = hull[(k + 1) % n], c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)
        if c > 1e-9 { if sign < 0 { return false }; sign = 1 } else if c < -1e-9 { if sign > 0 { return false }; sign = -1 }
    }
    return true
}
func deskHullArea(_ hull: [DeskPoint]) -> Double {
    var s = 0.0
    for k in 0..<hull.count { let a = hull[k], b = hull[(k + 1) % hull.count]; s += a.x * b.y - b.x * a.y }
    return abs(s) / 2
}

// ── hands (never objects, never reference) ──
/// Capsules in grid pixels around each hand's bones and its forearm. `hands`: each hand's joints (name → [x, y,
/// confidence], 0–1 of the frame, top-left origin).
func deskHandZones(_ hands: [[String: [Double]]], width w: Int, height h: Int) -> [DeskZone] {
    var out: [DeskZone] = []
    for j in hands {
        func at(_ n: String) -> DeskPoint? { guard let q = j[n], q.count >= 3, q[2] >= 0.3 else { return nil }; return DeskPoint(x: q[0] * Double(w), y: q[1] * Double(h)) }
        guard let wrist = at("wrist"), let knuckle = at("middleMCP") else { continue }
        let palm = hypot(knuckle.x - wrist.x, knuckle.y - wrist.y)
        guard palm > 1 else { continue }
        let r = palm * DESK_HAND_RADIUS_PALMS
        func seg(_ a: String, _ b: String) { if let p = at(a), let q = at(b) { out.append(DeskZone(ax: p.x, ay: p.y, bx: q.x, by: q.y, r: r)) } }
        for f in ["index", "middle", "ring", "little"] { seg("wrist", "\(f)MCP"); seg("\(f)MCP", "\(f)PIP"); seg("\(f)PIP", "\(f)DIP"); seg("\(f)DIP", "\(f)Tip") }
        seg("wrist", "thumbCMC"); seg("thumbCMC", "thumbMP"); seg("thumbMP", "thumbIP"); seg("thumbIP", "thumbTip")
        out.append(DeskZone(ax: wrist.x, ay: wrist.y, bx: wrist.x + (wrist.x - knuckle.x) * DESK_FOREARM_LENGTH_PALMS, by: wrist.y + (wrist.y - knuckle.y) * DESK_FOREARM_LENGTH_PALMS, r: palm * DESK_FOREARM_RADIUS_PALMS, forearm: true))
    }
    return out
}

// ── desk memory (D2) ──
struct DeskEvent {
    let id: Int
    let kind: String          // "appeared", "removed", "changed"
    let t: Double
    let x0: Int; let y0: Int; let x1: Int; let y1: Int   // box in grid pixels (x1, y1 exclusive)
    let hull: [DeskPoint]
    let cells: Int; let live: Int; let ref: Int
    let share: Double         // the outline's share of the work area
    var edge = false          // v6.8.8 D2: it lies across the edge of the work area (DESK_EDGE_QUIET_MS)
}
struct DeskStep {
    var state = "learning"    // "learning", "watching", "relearning"
    var events: [DeskEvent] = []
    var changedShare = 0.0, lightShare = 0.0, noise = 0.0
    var relearned = false, suggestRecalibrate = false
}

final class DeskMemory {
    let w: Int, h: Int, cols: Int, rows: Int
    private var smooth: [Double], prev: [UInt8], liveE: [Double], refE: [Double], flag: [UInt8]
    private(set) var mask: [UInt8]
    private var border: [UInt8], known: [UInt8], changed: [UInt8]
    private var nLive: [Int], nRef: [Int], cellMean: [Double], slowMean: [Double]
    private var handAt: [Double], movedAt: [Double], changedSince: [Double]
    private var label: [Int]
    private var first = true, lastT = 0.0, relearnSince = -1.0, lastHandT = -Double.infinity
    private(set) var state = "learning"
    private var relearns: [Double] = []
    private var candidates: [(cells: [Int], since: Double)] = []
    private var nextEvent = 1
    private var noise: [(t: Double, share: Double)] = []
    private(set) var maskCells = 0
    private(set) var frames = 0
    let toDesk: [Double]?

    /// `corners`: the work area, 0–1 of the frame (near-left, near-right, far-right, far-left).
    init(width: Int, height: Int, corners: [DeskPoint]) {
        w = width; h = height; cols = width / DESK_CELL; rows = height / DESK_CELL
        let n = w * h, c = cols * rows
        smooth = [Double](repeating: 0, count: n); prev = [UInt8](repeating: 0, count: n); liveE = [Double](repeating: 0, count: n); refE = [Double](repeating: 0, count: n); flag = [UInt8](repeating: 0, count: n)
        mask = [UInt8](repeating: 0, count: c); border = [UInt8](repeating: 0, count: c); known = [UInt8](repeating: 0, count: c); changed = [UInt8](repeating: 0, count: c)
        nLive = [Int](repeating: 0, count: c); nRef = [Int](repeating: 0, count: c); cellMean = [Double](repeating: 0, count: c); slowMean = [Double](repeating: 0, count: c)
        handAt = [Double](repeating: -Double.infinity, count: c); movedAt = [Double](repeating: -Double.infinity, count: c); changedSince = [Double](repeating: -1, count: c)
        label = [Int](repeating: 0, count: c)
        let m = deskHomography(corners.map { DeskPoint(x: $0.x * Double(width), y: $0.y * Double(height)) })
        let inv = m.flatMap { deskInvert3($0) }
        toDesk = inv
        if let inv = inv {
            for cy in 0..<rows { for cx in 0..<cols {
                let p = deskApply(inv, Double(cx * DESK_CELL) + Double(DESK_CELL) / 2, Double(cy * DESK_CELL) + Double(DESK_CELL) / 2)
                if p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 && cx > 0 && cy > 0 && cx < cols - 1 && cy < rows - 1 { mask[cy * cols + cx] = 1; maskCells += 1 }
            } }
        }
        for cy in 0..<rows { for cx in 0..<cols {
            let k = cy * cols + cx
            if mask[k] != 0 && (mask[k - 1] == 0 || mask[k + 1] == 0 || mask[k - cols] == 0 || mask[k + cols] == 0) { border[k] = 1 }
        } }
    }
    var usable: Bool { maskCells >= 12 }
    /// Forget the reference and learn the desk again (the relearn button, a light scene change).
    func relearn() {
        for k in 0..<known.count { known[k] = 0; changedSince[k] = -1 }
        candidates = []; state = "learning"; relearnSince = -1
    }

    /// One analysed frame. `luma`: w*h brightness bytes. `zones`: deskHandZones(). Returns what happened.
    func step(_ luma: [UInt8], tMs: Double, zones: [DeskZone]) -> DeskStep {
        let wasFirst = first, dt = wasFirst ? 0 : max(0, tMs - lastT)
        first = false; lastT = tMs; frames += 1
        let a = wasFirst ? 1 : 1 - exp(-dt / DESK_SMOOTH_MS), b = wasFirst ? 1 : 1 - exp(-dt / DESK_REF_MS), l = wasFirst ? 1 : 1 - exp(-dt / DESK_LIGHT_MS)
        let n = w * h, C = DESK_CELL
        guard luma.count == n else { return DeskStep(state: state) }
        for i in 0..<n { smooth[i] += (Double(luma[i]) - smooth[i]) * a }
        for y in 1..<(h - 1) {
            var i = y * w + 1
            for _ in 1..<(w - 1) {
                let g = abs(smooth[i + 1] - smooth[i - 1]) + abs(smooth[i + w] - smooth[i - w])
                liveE[i] = g / ((smooth[i + 1] + smooth[i - 1] + smooth[i + w] + smooth[i - w]) / 4 + DESK_EDGE_FLOOR)
                i += 1
            }
        }
        // hands and forearms
        for z in zones {
            let r = z.r + Double(C) * 0.75
            let x0 = max(0, Int(floor((min(z.ax, z.bx) - r) / Double(C)))), x1 = min(cols - 1, Int(floor((max(z.ax, z.bx) + r) / Double(C))))
            let y0 = max(0, Int(floor((min(z.ay, z.by) - r) / Double(C)))), y1 = min(rows - 1, Int(floor((max(z.ay, z.by) + r) / Double(C))))
            if x0 > x1 || y0 > y1 { continue }
            let dx = z.bx - z.ax, dy = z.by - z.ay, len2 = dx * dx + dy * dy
            for cy in y0...y1 { for cx in x0...x1 {
                let px = Double(cx * C) + Double(C) / 2 - z.ax, py = Double(cy * C) + Double(C) / 2 - z.ay
                let t = len2 > 0 ? max(0, min(1, (px * dx + py * dy) / len2)) : 0
                let ex = px - t * dx, ey = py - t * dy
                if ex * ex + ey * ey <= r * r { handAt[cy * cols + cx] = tMs; lastHandT = tMs }
            } }
        }
        // per cell: movement, brightness, differing pixels
        var lightCells = 0, changedCells = 0, knownFree = 0, handCells = 0, structured = 0, structuredChanged = 0
        let area = Double(C * C)
        for cy in 0..<rows { for cx in 0..<cols {
            let k = cy * cols + cx
            if mask[k] == 0 { continue }
            var sum = 0.0, diff = 0.0, live = 0, ref = 0, strong = 0
            for y in (cy * C)..<(cy * C + C) {
                var i = y * w + cx * C
                for _ in 0..<C {
                    let v = Double(luma[i])
                    sum += v; diff += abs(v - Double(prev[i])); flag[i] = 0
                    if liveE[i] >= DESK_T_HI || refE[i] >= DESK_T_HI { strong += 1 }
                    if liveE[i] >= DESK_T_HI && quiet(refE, i) { live += 1; flag[i] = 1 }
                    else if refE[i] >= DESK_T_HI && quiet(liveE, i) { ref += 1; flag[i] = 2 }
                    i += 1
                }
            }
            let mean = sum / area
            if !wasFirst && diff / area > DESK_MOTION_BASE + DESK_MOTION_SHARE * mean { movedAt[k] = tMs }
            cellMean[k] = mean
            if wasFirst { slowMean[k] = mean }
            if abs(mean - slowMean[k]) / (slowMean[k] + 16) > DESK_LIGHT_DEV { lightCells += 1 }
            slowMean[k] += (mean - slowMean[k]) * l
            nLive[k] = live; nRef[k] = ref
            let inHand = tMs - handAt[k] <= DESK_HAND_LINGER_MS, calm = !inHand && tMs - movedAt[k] >= DESK_CALM_MS
            if inHand { handCells += 1 }
            if known[k] == 0 {   // never learned (the start, a relearn): take it as it is, once it is calm
                changed[k] = 0; changedSince[k] = -1
                if calm && state != "relearning" { adopt(k) }
                continue
            }
            changed[k] = live + ref >= DESK_CELL_MIN ? 1 : 0
            if changed[k] != 0 { if changedSince[k] < 0 { changedSince[k] = tMs } } else { changedSince[k] = -1 }
            if !inHand {
                knownFree += 1
                if changed[k] != 0 { changedCells += 1 }
                if strong >= DESK_CELL_MIN { structured += 1; if changed[k] != 0 { structuredChanged += 1 } }
            }
            if changed[k] == 0 && calm {
                for y in (cy * C)..<(cy * C + C) { var i = y * w + cx * C; for _ in 0..<C { refE[i] += (liveE[i] - refE[i]) * b; i += 1 } }
            }
            // Leftovers nobody claimed (specks, something lying across the edge), with no hand in view for a while: learn them.
            else if changed[k] != 0 && calm && tMs - changedSince[k] >= DESK_QUIET_ABSORB_MS && tMs - lastHandT >= DESK_QUIET_ABSORB_MS { adopt(k) }
        } }
        prev = luma
        var out = DeskStep(state: state)
        out.changedShare = knownFree > 0 ? Double(changedCells) / Double(knownFree) : 0
        out.lightShare = maskCells > 0 ? Double(lightCells) / Double(maskCells) : 0

        // a light scene change or a bumped camera: relearn everything once it is calm again
        let scene = structured >= DESK_SCENE_MIN_CELLS && Double(structuredChanged) >= Double(structured) * DESK_SCENE_SHARE
        if out.lightShare >= DESK_LIGHT_SHARE && state != "relearning" { state = "relearning"; relearnSince = tMs; candidates = [] }
        if state == "relearning" {
            if out.lightShare >= 0.05 { relearnSince = tMs }
            else if tMs - relearnSince >= DESK_RELEARN_CALM_MS {
                relearn(); out.relearned = true; relearns.append(tMs)
                while let f = relearns.first, tMs - f > DESK_RECALIBRATE_WITHIN_MS { relearns.removeFirst() }
            }
        } else if state == "learning" {
            var learned = 0
            for k in 0..<known.count where mask[k] != 0 && known[k] != 0 { learned += 1 }
            if maskCells > 0 && Double(learned) >= Double(maskCells) * 0.9 { state = "watching" }
        } else {
            out.events = settle(tMs, scene: scene)
            if state == "relearning" { relearnSince = tMs; candidates = [] }
        }
        out.state = state; out.suggestRecalibrate = relearns.count >= DESK_RECALIBRATE_RELEARNS

        // referenceNoise: how much of the area "changed" on its own, over the last ten seconds with no hand in view
        if state == "watching" && handCells == 0 && out.events.isEmpty { noise.append((t: tMs, share: out.changedShare)) }
        while let f = noise.first, tMs - f.t > DESK_NOISE_WINDOW_MS { noise.removeFirst() }
        var s = 0.0
        for q in noise { s += q.share }
        out.noise = noise.isEmpty ? 0 : s / Double(noise.count)
        return out
    }
    /// No edge of `map` at or beside pixel i (one pixel of slack for camera shake).
    private func quiet(_ map: [Double], _ i: Int) -> Bool {
        let T = DESK_T_LO
        return map[i] < T && map[i - 1] < T && map[i + 1] < T && map[i - w] < T && map[i + w] < T && map[i - w - 1] < T && map[i - w + 1] < T && map[i + w - 1] < T && map[i + w + 1] < T
    }
    /// The cell as it looks now becomes the reference.
    private func adopt(_ k: Int) {
        let cx = k % cols, cy = (k - cx) / cols, C = DESK_CELL
        for y in (cy * C)..<(cy * C + C) { var i = y * w + cx * C; for _ in 0..<C { refE[i] = liveE[i]; i += 1 } }
        known[k] = 1; changed[k] = 0; changedSince[k] = -1
    }
    private func eligible(_ k: Int, _ tMs: Double) -> Bool { mask[k] != 0 && known[k] != 0 && changed[k] != 0 && tMs - handAt[k] > DESK_HAND_LINGER_MS }
    /// The settle rule: groups of changed cells → candidates → events.
    private func settle(_ tMs: Double, scene: Bool) -> [DeskEvent] {
        let C = DESK_CELL
        for k in 0..<label.count { label[k] = 0 }
        var groups: [(cells: [Int], touchesHand: Bool, touchesBorder: Bool, moving: Bool, live: Int, ref: Int)] = []
        for k0 in 0..<label.count {
            if label[k0] != 0 || !eligible(k0, tMs) { continue }
            let id = groups.count + 1
            var cells = [k0]; label[k0] = id
            var touchesHand = false, touchesBorder = false, moving = false, live = 0, ref = 0
            var q = 0
            while q < cells.count {
                let k = cells[q], cx = k % cols, cy = (k - cx) / cols
                q += 1
                live += nLive[k]; ref += nRef[k]
                if border[k] != 0 { touchesBorder = true }
                if tMs - movedAt[k] < DESK_CALM_MS { moving = true }
                // neighbours within two cells: a ring of edge cells with small gaps is still one thing
                for dy in -2...2 { for dx in -2...2 {
                    let x = cx + dx, y = cy + dy
                    if (dx == 0 && dy == 0) || x < 0 || y < 0 || x >= cols || y >= rows { continue }
                    let j = y * cols + x
                    if mask[j] != 0 && tMs - handAt[j] <= DESK_HAND_LINGER_MS { touchesHand = true }
                    if label[j] == 0 && eligible(j, tMs) { label[j] = id; cells.append(j) }
                } }
            }
            cells.sort()
            groups.append((cells: cells, touchesHand: touchesHand, touchesBorder: touchesBorder, moving: moving, live: live, ref: ref))
        }
        var next: [(cells: [Int], since: Double)] = [], events: [DeskEvent] = []
        // most of what has any structure differs, in several places at once: the camera was bumped, not an object moved
        if scene && groups.filter({ $0.live + $0.ref >= DESK_EVENT_MIN_PIXELS }).count >= DESK_SCENE_GROUPS { state = "relearning"; return events }
        for g in groups {
            if g.live + g.ref < DESK_EVENT_MIN_PIXELS { continue }
            // the same group as last frame keeps its clock; a group that grew, shrank or shifted starts again
            var since = tMs
            for c in candidates {
                var both = 0, i = 0, j = 0
                while i < c.cells.count && j < g.cells.count {
                    if c.cells[i] == g.cells[j] { both += 1; i += 1; j += 1 } else if c.cells[i] < g.cells[j] { i += 1 } else { j += 1 }
                }
                if both * 10 >= (c.cells.count + g.cells.count - both) * 6 { since = c.since; break }
            }
            if g.moving || g.touchesHand { since = tMs }
            // v6.8.8 D2: across the edge only with no hand in view for DESK_EDGE_QUIET_MS (an arm reaching in has its hand in view)
            let edgeReady = g.touchesBorder && !g.moving && tMs - lastHandT >= DESK_EDGE_QUIET_MS
            if tMs - since >= DESK_SETTLE_MS && (!g.touchesBorder || edgeReady) {
                var pts: [DeskPoint] = []
                for k in g.cells {
                    let cx = k % cols, cy = (k - cx) / cols
                    for y in (cy * C)..<(cy * C + C) { var i = y * w + cx * C; for x in (cx * C)..<(cx * C + C) { if flag[i] != 0 { pts.append(DeskPoint(x: Double(x), y: Double(y))) }; i += 1 } }
                }
                let hull = deskConvexHull(pts)
                var x0 = Double.infinity, y0 = Double.infinity, x1 = -Double.infinity, y1 = -Double.infinity
                for p in hull { if p.x < x0 { x0 = p.x }; if p.x > x1 { x1 = p.x }; if p.y < y0 { y0 = p.y }; if p.y > y1 { y1 = p.y } }
                guard !hull.isEmpty else { continue }
                let kind = g.ref >= 3 * g.live ? "removed" : g.live >= 3 * g.ref ? "appeared" : "changed"
                events.append(DeskEvent(id: nextEvent, kind: kind, t: tMs, x0: Int(x0), y0: Int(y0), x1: Int(x1) + 1, y1: Int(y1) + 1, hull: hull, cells: g.cells.count, live: g.live, ref: g.ref,
                                        share: deskHullArea(hull) / Double(maskCells * C * C), edge: g.touchesBorder))
                nextEvent += 1
                // it is part of the desk now: the cells of the group, those inside its outline, and one cell around
                var take = Set(g.cells)
                for cy in (Int(y0) / C)...(Int(y1) / C) { for cx in (Int(x0) / C)...(Int(x1) / C) {
                    if deskInsideHull(hull, Double(cx * C) + Double(C) / 2, Double(cy * C) + Double(C) / 2) { take.insert(cy * cols + cx) }
                } }
                for k in Array(take) {
                    let cx = k % cols, cy = (k - cx) / cols
                    for dy in -1...1 { for dx in -1...1 { let x = cx + dx, y = cy + dy; if x >= 0 && y >= 0 && x < cols && y < rows { take.insert(y * cols + x) } } }
                }
                for k in take where mask[k] != 0 && tMs - handAt[k] > DESK_HAND_LINGER_MS { adopt(k) }
            } else { next.append((cells: g.cells, since: since)) }
        }
        candidates = next
        return events
    }

    // ── what a debug snapshot shows (D9): the grids at analysis size, never a camera picture ──
    /// Per cell: 0 outside the work area, 1 calm, 2 changed, 3 hand near, 4 not learned yet.
    func cellStates(tMs: Double) -> [UInt8] {
        var out = [UInt8](repeating: 0, count: cols * rows)
        for k in 0..<out.count where mask[k] != 0 { out[k] = known[k] == 0 ? 4 : tMs - handAt[k] <= DESK_HAND_LINGER_MS ? 3 : changed[k] != 0 ? 2 : 1 }
        return out
    }
    /// The brightness grid as desk memory holds it now (smoothed), w*h bytes.
    func brightness() -> [UInt8] { smooth.map { UInt8(max(0, min(255, $0.rounded()))) } }
}

// ── the three signals (D3): does Apple's foreground instance agree with the changed region? ──
struct DeskAgreement { var instance = 0; var inside = 0.0; var cover = 0.0; var score = 0.0; var x0 = 0; var y0 = 0; var x1 = 0; var y1 = 0 }
/// `labels`: lw*lh instance labels of a crop (0 = background). `hull`: the changed region's outline in the crop's label
/// pixels. Returns the instance that best matches it: `inside` = share of the instance within the region, `cover` =
/// share of the region the instance fills, `score` = the smaller of the two. An instance that reaches all four sides of
/// the crop is the desk, not an object, and is skipped. instance 0 = none.
func deskAgreement(labels: [UInt8], width lw: Int, height lh: Int, hull: [DeskPoint]) -> DeskAgreement {
    var total = [Int](repeating: 0, count: 256), over = [Int](repeating: 0, count: 256)
    var x0 = [Int](repeating: lw, count: 256), y0 = [Int](repeating: lh, count: 256), x1 = [Int](repeating: -1, count: 256), y1 = [Int](repeating: -1, count: 256)
    var region = 0
    guard labels.count == lw * lh else { return DeskAgreement() }
    for y in 0..<lh { for x in 0..<lw {
        let inside = deskInsideHull(hull, Double(x) + 0.5, Double(y) + 0.5), n = Int(labels[y * lw + x])
        if inside { region += 1 }
        if n == 0 { continue }
        total[n] += 1; if inside { over[n] += 1 }
        if x < x0[n] { x0[n] = x }; if x > x1[n] { x1[n] = x }; if y < y0[n] { y0[n] = y }; if y > y1[n] { y1[n] = y }
    } }
    var best = DeskAgreement()
    for n in 1..<256 {
        if total[n] == 0 || region == 0 { continue }
        if x0[n] <= 0 && y0[n] <= 0 && x1[n] >= lw - 1 && y1[n] >= lh - 1 { continue }
        let inside = Double(over[n]) / Double(total[n]), cover = Double(over[n]) / Double(region), score = min(inside, cover)
        if score > best.score { best = DeskAgreement(instance: n, inside: inside, cover: cover, score: score, x0: x0[n], y0: y0[n], x1: x1[n] + 1, y1: y1[n] + 1) }
    }
    return best
}
/// The instance at a point of the crop, or the nearest within `radius` label pixels (pointing at something). 0 = none.
func deskInstanceAt(labels: [UInt8], width lw: Int, height lh: Int, px: Double, py: Double, radius: Double) -> Int {
    var best = 0, bestD = Double.infinity
    let r = Int(ceil(radius)), cx = Int(px.rounded()), cy = Int(py.rounded())
    guard labels.count == lw * lh, lw > 0, lh > 0 else { return 0 }
    let ya = max(0, cy - r), yb = min(lh - 1, cy + r), xa = max(0, cx - r), xb = min(lw - 1, cx + r)
    if ya > yb || xa > xb { return 0 }
    for y in ya...yb { for x in xa...xb {
        let n = Int(labels[y * lw + x])
        if n == 0 { continue }
        let d = (Double(x) - px) * (Double(x) - px) + (Double(y) - py) * (Double(y) - py)
        if d <= radius * radius && d < bestD { best = n; bestD = d }
    } }
    return best
}
/// Where one instance is in the crop: its box, pixel count, and outline (convex hull of its pixels).
func deskInstanceShape(labels: [UInt8], width lw: Int, height lh: Int, instance: Int) -> (count: Int, hull: [DeskPoint], x0: Int, y0: Int, x1: Int, y1: Int) {
    var pts: [DeskPoint] = [], count = 0
    var x0 = lw, y0 = lh, x1 = -1, y1 = -1
    guard labels.count == lw * lh else { return (0, [], 0, 0, 0, 0) }
    for y in 0..<lh {
        var firstX = -1, lastX = -1
        for x in 0..<lw where Int(labels[y * lw + x]) == instance { count += 1; if firstX < 0 { firstX = x }; lastX = x }
        if firstX >= 0 {
            pts.append(DeskPoint(x: Double(firstX), y: Double(y))); if lastX != firstX { pts.append(DeskPoint(x: Double(lastX), y: Double(y))) }
            if firstX < x0 { x0 = firstX }; if lastX > x1 { x1 = lastX }; if y < y0 { y0 = y }; if y > y1 { y1 = y }
        }
    }
    return (count, deskConvexHull(pts), x0, y0, x1 + 1, y1 + 1)
}

// ── capture from the hand (v6.8.8 D1R; it replaces the D1 tracker that a "removed" event started) ──
// The tracker is made when the Desk Lab starts a capture (`desk {do: "capture", on: true, from: "hand"}`) and lives until
// the Desk Lab ends it. It needs nothing from desk memory: no "removed" event, no size at rest, no work area.
//   Which hand   None is followed at first: every hand in view may be tried (DESK_SIDES_GAP_MS between tries), and the
//                hand whose cut finds something that is not hand is followed from then on (deskHeldPick; with two such
//                hands, the one with the longer palm: it is the one raised to a camera that looks down). A hand that
//                holds nothing is never followed.
//   Following    Each frame the followed hand is the palm within DESK_HELD_FOLLOW_PALMS palm lengths of where it was.
//                With none there for DESK_HELD_LOST_MS it is lost (counted); then, as at the start, a hand is followed
//                only once its cut finds something held. Another hand in view is never taken for it by being nearest.
//   Letting go   DESK_HELD_MISSES tries in a row in which the followed hand held nothing: it is no longer followed.
// While a hand is followed it says "take a view now" when that hand has been in view and steady for
// DESK_SIDES_STEADY_MS, at least DESK_SIDES_GAP_MS after the last try, up to DESK_CAPTURE_MAX views kept. A try that
// keeps nothing adds nothing and says why. No model decides.
// Palm lengths are only a unit for "steady", for following and for the crop around the hand, never a gesture.
let DESK_SIDES_GAP_MS = 1200.0, DESK_SIDES_STEADY_MS = 400.0, DESK_SIDES_STEADY_PALMS = 0.15
/// A capture keeps at most this many views: the front (the first kept), eight round, three turned over.
let DESK_CAPTURE_MAX = 12
let DESK_HELD_FOLLOW_PALMS = 2.0, DESK_HELD_LOST_MS = 1000.0
let DESK_HELD_MISSES = 3
/// The ids a capture from the hand is known by start above this (kept views are 200001 on, pointed objects 100001 on).
let DESK_HELD_ID_MIN = 300000
/// A view is kept only when it is, beyond the cut itself (deskSideCut):
///   sharp enough       deskSharpness of the kept pixels at least DESK_CAPTURE_SHARP_MIN ("blurry");
///   big enough         the kept box's short side at least DESK_CAPTURE_SIDE_MIN picture pixels ("too-small");
///   mostly not hand    at most DESK_CAPTURE_HAND_MAX of what was in the grip lies inside the hand capsules ("mostly-hand").
///                      0.85, not a half: the capsules are wider than the hand (0.9 palm around every bone) and the
///                      forearm counts as hand; the D0 receipt's median for the largest instance was already 0.62;
///   different enough   deskViewDifference from the last kept view at least DESK_CAPTURE_DIFF_MIN ("same-view").
let DESK_CAPTURE_SHARP_MIN = 1.5, DESK_CAPTURE_SIDE_MIN = 48.0, DESK_CAPTURE_HAND_MAX = 0.85, DESK_CAPTURE_DIFF_MIN = 0.08
/// A view's signature: its cut-out as a DESK_CAPTURE_SIGN × DESK_CAPTURE_SIGN gray thumbnail (what is cut away is black).
let DESK_CAPTURE_SIGN = 16, DESK_CAPTURE_ASPECT = 1.25

/// How sharp the kept pixels are: the mean absolute Laplacian (4 neighbours) of `gray` over the pixels that are kept
/// together with their four neighbours, in gray levels (0–255), 2 places. 0 with fewer than 50 such pixels.
func deskSharpness(gray: [UInt8], keep: [UInt8], width w: Int, height h: Int) -> Double {
    guard w > 2, h > 2, gray.count == w * h, keep.count == w * h else { return 0 }
    var sum = 0, n = 0
    for y in 1..<(h - 1) { for x in 1..<(w - 1) {
        let i = y * w + x
        if keep[i] == 0 || keep[i - 1] == 0 || keep[i + 1] == 0 || keep[i - w] == 0 || keep[i + w] == 0 { continue }
        sum += abs(4 * Int(gray[i]) - Int(gray[i - 1]) - Int(gray[i + 1]) - Int(gray[i - w]) - Int(gray[i + w])); n += 1
    } }
    return n >= 50 ? (Double(sum) / Double(n) * 100).rounded() / 100 : 0
}
/// How different two views are, 0–1, 3 places: the mean absolute difference of their signatures over the full range; 1
/// when either is missing or the outline's width / height changed by DESK_CAPTURE_ASPECT times or more.
func deskViewDifference(_ a: [UInt8], _ b: [UInt8], aspectA: Double, aspectB: Double) -> Double {
    guard !a.isEmpty, a.count == b.count, aspectA > 0, aspectB > 0 else { return 1 }
    if max(aspectA, aspectB) / min(aspectA, aspectB) >= DESK_CAPTURE_ASPECT { return 1 }
    var sum = 0
    for i in 0..<a.count { sum += abs(Int(a[i]) - Int(b[i])) }
    return (Double(sum) / Double(a.count) / 255 * 1000).rounded() / 1000
}
let DESK_SIDES_AREA_MIN = 0.25, DESK_SIDES_AREA_MAX = 6.0, DESK_SIDES_SLIVER = 6.0
let DESK_SIDES_CROP_PALMS = 2.5
/// The grip: around each hand capsule, this many times its radius. An instance with a pixel in it is "in the hand".
let DESK_SIDES_GRIP = 1.5
// v6.8.8 D1, the held-object cut judged against the holding hand in the same picture (the planner's correction from the
// receipt on 9cab4d60: lift stayed 1 because the palm at the desk was unknown on most tries, and the kept area against
// the outline at rest had a median of 8 with two tries over 12, which no lift explains: the outline at rest is not a
// reference to judge by). With `palm` (the holding hand's palm length at the try) the cut needs nothing remembered:
//   size     the kept area in square palm lengths: DESK_HELD_MIN_PALM2 … DESK_HELD_MAX_PALM2. A palm (wrist to middle
//            knuckle) is about 10 cm, so a square palm is about 100 cm². Lower 0.1 (about 10 cm², a 3 cm square showing
//            past the fingers: less is a scrap of the mask, not an object). Upper 12 (about 1200 cm², the face of a
//            30 × 40 cm box: one hand does not hold more than that up to a camera; more is arm, sleeve, body or desk
//            joined to the instance). The ratio does not change with distance: hand and object grow together.
//   sliver   the kept box's short side under DESK_HELD_SLIVER_PALMS palm lengths (about 2 cm).
//   surface  the "desk" rule. Cause named by the same receipt (noFgSpanning 2 of 2, crop span share 0.81, hand share
//            0.56): hand, forearm and object as one instance touched all four edges of a crop only 1.5 palms wider than
//            the hand and was skipped as the desk. Now the hand is taken away first and what is left is judged: an
//            instance is the desk only when what is left of it fills DESK_SIDES_SURFACE of all the crop that is not
//            hand. A desk surface runs under everything, so it fills that; a held object has background round it. The
//            crop also grew to DESK_SIDES_CROP_PALMS 2.5 (from 1.5), so a held object has room not to fill it. An
//            object that still fills it is over DESK_HELD_MAX_PALM2 anyway (the crop is over 40 square palms).
// Without `palm` (0) the cut is the old one throughout (area at rest × DESK_SIDES_AREA_MIN…MAX, sliver in grid pixels,
// the four-edges box rule): kept so the measuring switch shows old against new on the same tries.
let DESK_HELD_MIN_PALM2 = 0.1, DESK_HELD_MAX_PALM2 = 12.0, DESK_HELD_SLIVER_PALMS = 0.2, DESK_SIDES_SURFACE = 0.85
// v6.8.8 D1 correction (Ty's desk-3 receipt on 0ae77481: too-big on 7 of 25 tries of a USB-stick-sized object, which
// is under a fifth of a square palm, so over 11 square palms of something else were in the kept shape). What the cut
// let in that a hand does not hold, fixed with `palm` (the old cut, `palm` 0, is unchanged):
//   forearm  an instance counted as "in the grip" when it reached within DESK_SIDES_GRIP of ANY capsule, the forearm's
//            too (8 palm lengths long): whatever lay beside the arm was kept whole. Now only the hand's own bones
//            make a grip; the forearm is trimmed and holds nothing (as ObjectCutout.swift's `trimOnly` already does).
//   behind   every pixel of a used instance outside the capsules was kept, so when hand, arm and object are one
//            instance (the usual case: the receipts' largest instance is 0.5 to 0.6 hand) the sleeve, upper arm and
//            body outside the 0.8-palm forearm capsule were "object". Now what lies more than
//            DESK_HELD_BEHIND_PALMS palm lengths behind the wrist, along the forearm, is never kept.
let DESK_HELD_BEHIND_PALMS = 1.0
// v6.8.8 D2, the cut keeps what is NEW at the hand, not what is near it. Cause (Checkpoint D1R on 0b8d67c7: Ty held a USB
// stick a few centimetres above his keyboard and the copy was a piece of the keyboard with a hand-shaped hole): every
// foreground instance with a pixel in the grip was used unless it filled 85% of the crop, and from a camera above the
// desk whatever lies under or beside the hand is "in the grip" as much as the thing held. Nothing asked whether it was
// already on the desk. Now, with `palm`, the cut is also given the crop in gray (`gray`) and the same place in the last
// picture with no hand in it (`empty`; HandPoseModule keeps it, at most once a second), both at the label grid's size:
//   differs     a pixel whose two gray levels are more than DESK_NEW_TOL apart (20 of 255: webcam noise after the
//               downscale is a few levels; a key, a stick or a shadow edge is tens);
//   new         an instance is used only when more than DESK_NEW_MOST (a half) of the pixels it would give (not hand,
//               not behind the wrist) differ. The keyboard was there before the hand came; the held thing was not;
//   guard       when more than DESK_NEW_GUARD (a half) of the crop's background (no instance, not hand, not behind the
//               wrist) differs too (the exposure moved, or the camera did), or that background is under DESK_NEW_GUARD_MIN
//               of the crop, the comparison is not trusted for that try;
//   fallback    with no picture, or an untrusted one, only the instance with the largest share of its pixels inside the
//               grip is used (first among those that would give at least DESK_HELD_MIN_PALM2 square palms, so could be
//               kept), never every instance that touches it.
// A try refused because the comparison was trusted and nothing at the hand was new is "nothing-new". All first values.
let DESK_NEW_TOL = 20, DESK_NEW_MOST = 0.5, DESK_NEW_GUARD = 0.5, DESK_NEW_GUARD_MIN = 0.05
// `lift` (the palm now / the palm at the desk, deskRestPalm) decides nothing any more; it is still measured, so a
// receipt can say how often the palm at the desk was not known.
let DESK_SIDES_LIFT_MAX = 4.0
/// The palm at the desk: palms seen in the last DESK_REST_PALM_MS whose centre lay within DESK_REST_PALM_REACH palm
/// lengths of the object's box; at least DESK_REST_PALM_MIN of them.
let DESK_REST_PALM_MS = 4000.0, DESK_REST_PALM_REACH = 2.0
let DESK_REST_PALM_MIN = 3

/// One hand's palm: its centre (between the wrist and the middle knuckle), its length, and the box of its confident joints.
struct DeskPalm { let x: Double; let y: Double; let palm: Double; let x0: Double; let y0: Double; let x1: Double; let y1: Double }
func deskPalm(_ j: [String: [Double]], width w: Int, height h: Int) -> DeskPalm? {
    func at(_ n: String) -> DeskPoint? { guard let q = j[n], q.count >= 3, q[2] >= 0.3 else { return nil }; return DeskPoint(x: q[0] * Double(w), y: q[1] * Double(h)) }
    guard let wrist = at("wrist"), let knuckle = at("middleMCP") else { return nil }
    let palm = hypot(knuckle.x - wrist.x, knuckle.y - wrist.y)
    guard palm > 1 else { return nil }
    var x0 = Double.infinity, y0 = Double.infinity, x1 = -Double.infinity, y1 = -Double.infinity
    for n in j.keys { if let p = at(n) { x0 = min(x0, p.x); y0 = min(y0, p.y); x1 = max(x1, p.x); y1 = max(y1, p.y) } }
    return DeskPalm(x: (wrist.x + knuckle.x) / 2, y: (wrist.y + knuckle.y) / 2, palm: palm, x0: x0, y0: y0, x1: x1, y1: y1)
}

/// One palm seen in one frame: when, its centre and its length (grid pixels).
struct DeskPalmSeen { let t: Double; let x: Double; let y: Double; let palm: Double }
/// The palm length of the hand that took an object, while it was at the desk: the lower quartile of the palms seen near
/// the object's box (x0…y1, grid pixels). The hand is farthest from a camera that looks down when it is at the desk, so
/// its palm is shortest then; the lower quartile, not the least, so one bad frame does not decide. 0: not known.
func deskRestPalm(_ seen: [DeskPalmSeen], x0: Double, y0: Double, x1: Double, y1: Double) -> Double {
    var near: [Double] = []
    for p in seen {
        let reach = p.palm * DESK_REST_PALM_REACH
        if p.x >= x0 - reach && p.x <= x1 + reach && p.y >= y0 - reach && p.y <= y1 + reach { near.append(p.palm) }
    }
    guard near.count >= DESK_REST_PALM_MIN else { return 0 }
    near.sort()
    return near[(near.count - 1) / 4]
}
/// How much nearer the camera the holding hand is than it was at the desk (see DESK_SIDES_LIFT_MAX). 1 when not known.
func deskLift(palm: Double, restPalm: Double) -> Double {
    guard palm > 0, restPalm > 0 else { return 1 }
    return max(1, min(DESK_SIDES_LIFT_MAX, palm / restPalm))
}

/// Which of the hands tried is the one holding something: among those whose cut found something held, the one with the
/// longest palm; with none, the one with the longest palm (its reason is the one reported). -1 with no hand.
func deskHeldPick(held: [Bool], palms: [Double]) -> Int {
    var best = -1
    for i in 0..<palms.count {
        if best < 0 { best = i; continue }
        if held[i] != held[best] { if held[i] { best = i }; continue }
        if palms[i] > palms[best] { best = i }
    }
    return best
}
final class DeskHeld {
    let object: Int, since: Double
    private(set) var views = 0, tries = 0, lost = 0
    private(set) var pending = false
    /// On from the start; off once the Desk Lab ends the capture, or at DESK_CAPTURE_MAX views.
    private(set) var capturing = true
    /// The last kept view's signature and its outline's width / height (empty, 0: none yet in this capture).
    private(set) var lastSign: [UInt8] = [], lastAspect = 0.0
    /// A hand is followed (its cut found something held).
    private(set) var following = false
    /// The hands a view may be tried of this frame: the followed hand alone, or, with none followed, every hand in view.
    private(set) var hands: [DeskPalm] = []
    private var misses = 0
    private var lastTry = -Double.infinity, followSince = -1.0, seenAt = -Double.infinity
    private var at = DeskPoint(x: 0, y: 0)
    private var track: [(t: Double, x: Double, y: Double)] = []
    init(object: Int, tMs: Double) { self.object = object; self.since = tMs }
    /// The Desk Lab ended the capture: nothing more is tried.
    func stop() { capturing = false; hands = [] }
    /// One analysed frame (`joints`: each hand's joints, 0–1 of the frame). True: take a view now, of `hands`.
    func feed(_ joints: [[String: [Double]]], width w: Int, height h: Int, tMs: Double) -> Bool {
        if !capturing { hands = []; return false }
        var palms: [DeskPalm] = []
        for j in joints { if let p = deskPalm(j, width: w, height: h) { palms.append(p) } }
        if following {
            var best: DeskPalm? = nil, bestD = Double.infinity
            for p in palms { let d = hypot(p.x - at.x, p.y - at.y); if d <= DESK_HELD_FOLLOW_PALMS * p.palm && d < bestD { best = p; bestD = d } }
            if let p = best {
                hands = [p]; at = DeskPoint(x: p.x, y: p.y); seenAt = tMs
                if followSince < 0 { followSince = tMs }
                track.append((t: tMs, x: p.x, y: p.y))
                while let f = track.first, tMs - f.t > DESK_SIDES_STEADY_MS { track.removeFirst() }
                var moved = 0.0
                for q in track { moved = max(moved, hypot(q.x - p.x, q.y - p.y)) }
                let steady = tMs - followSince >= DESK_SIDES_STEADY_MS && moved < DESK_SIDES_STEADY_PALMS * p.palm
                return steady && !pending && tMs - lastTry >= DESK_SIDES_GAP_MS
            }
            hands = []; track = []; followSince = -1
            if tMs - seenAt <= DESK_HELD_LOST_MS { return false }
            following = false; misses = 0; lost += 1
        }
        hands = palms
        return !palms.isEmpty && !pending && tMs - lastTry >= DESK_SIDES_GAP_MS
    }
    /// A view is being taken (no other until it is done).
    func tried(tMs: Double) { pending = true; lastTry = tMs; tries += 1 }
    /// The view is done. `added`: it was kept (with its signature and its outline's width / height). `held`: the hand
    /// tried holds something that is not hand; (x, y): that hand's palm centre at the try, grid pixels.
    func done(added: Bool, held: Bool, x: Double = 0, y: Double = 0, sign: [UInt8] = [], aspect: Double = 0) {
        pending = false
        if added { views += 1; if !sign.isEmpty { lastSign = sign; lastAspect = aspect } }
        if held {
            misses = 0
            if !following { following = true; at = DeskPoint(x: x, y: y); seenAt = lastTry; followSince = -1; track = [] }
        } else if following {
            misses += 1
            if misses >= DESK_HELD_MISSES { following = false; misses = 0 }
        }
        if views >= DESK_CAPTURE_MAX { capturing = false }
    }
}

/// What is in the hand that is not the hand. `reason` says why nothing was found ("" when found): "no-foreground" (no
/// instance reaches into the grip), "only-hand" (the instances there reached the minimum, but not once the hand's own
/// pixels were taken away), "too-small" (under the minimum even with the hand), "too-big", "sliver" (the box's short side
/// under DESK_SIDES_SLIVER). `area`: the kept area, grid pixels; `ratio`: `area` / `restArea`, 2 places (-1 without a size at rest).
/// `handShare` (v6.8.8 D1): the share of the pixels of the instances in the grip that lie inside the hand capsules, 2 places (-1 with none).
/// `behindShare` (v6.8.8 D1 correction): of the used instances' pixels outside the hand capsules, the share trimmed as
/// behind the wrist, 2 places (-1 without `palm` or with none).
/// v6.8.8 D2, with `palm`: `newPicture` (both pictures given), `newTrusted`, `newGuard` (the share of the background that
/// differs, 2 places; -1 without a picture), `newShares` (each used instance's share of new pixels, 2 places, when
/// trusted), `newRefused` (instances refused as not new), `newFallback` (the largest-share-in-the-grip rule chose).
struct DeskSideCut { var found = false; var count = 0; var instances = 0; var x0 = 0; var y0 = 0; var x1 = 0; var y1 = 0; var keep: [UInt8] = []; var reason = ""; var area = 0.0; var ratio = -1.0; var handShare = -1.0; /** the kept area in square palm lengths, 2 places (-1 without `palm`) */ var palms = -1.0; var behindShare = -1.0
    var newPicture = false; var newTrusted = false; var newGuard = -1.0; var newShares: [Double] = []; var newRefused = 0; var newFallback = false }
/// `labels`: lw*lh instance labels of the crop around the holding hand (0 = background). `zones`: the hand capsules
/// (deskHandZones) in label pixels. Keeps the instances that reach into the grip (each capsule widened DESK_SIDES_GRIP
/// times), without the hand's own pixels (the capsules themselves); an instance
/// that reaches all four sides of the crop is the desk and is skipped. Found when the kept area, in grid pixels
/// (`gridPerLabel`: grid pixels per label pixel), is DESK_SIDES_AREA_MIN…DESK_SIDES_AREA_MAX times `restArea` and its box's
/// short side is at least DESK_SIDES_SLIVER grid pixels. `keep`: 1 for each kept pixel. Box x1, y1 exclusive.
/// `palm` (v6.8.8 D1): the holding hand's palm length at the try, grid pixels. Over 0: size, sliver and the desk rule
/// are judged against the hand (see DESK_HELD_MIN_PALM2); `restArea` then only gives `ratio`. 0: the old cut.
/// `gray`, `empty` (v6.8.8 D2, used only with `palm`): lw*lh gray levels of the crop now and of the same place in the last
/// picture with no hand; see DESK_NEW_TOL. Mirrored by desk-memory.mjs deskSideCut.
func deskSideCut(labels: [UInt8], width lw: Int, height lh: Int, zones: [DeskZone], restArea: Double, gridPerLabel s: Double, palm: Double = 0, gray: [UInt8]? = nil, empty: [UInt8]? = nil) -> DeskSideCut {
    var out = DeskSideCut()
    guard lw > 0, lh > 0, labels.count == lw * lh else { return out }
    var left = [Int](repeating: 0, count: 256), notHand = 0
    var inHand = [UInt8](repeating: 0, count: lw * lh), touches = [Bool](repeating: false, count: 256)
    var back = [UInt8](repeating: 0, count: lw * lh)
    let behindT = DESK_HELD_BEHIND_PALMS / DESK_FOREARM_LENGTH_PALMS
    // v6.8.8 D2: per instance, the pixels it would give, those of them inside the grip, and those that differ from `empty`
    let now = gray ?? [], before = empty ?? []
    let picture = palm > 0 && now.count == lw * lh && before.count == lw * lh
    var give = [Int](repeating: 0, count: 256), giveGrip = [Int](repeating: 0, count: 256), giveNew = [Int](repeating: 0, count: 256), bg = 0, bgNew = 0
    var ix0 = [Int](repeating: lw, count: 256), iy0 = [Int](repeating: lh, count: 256), ix1 = [Int](repeating: -1, count: 256), iy1 = [Int](repeating: -1, count: 256)
    for y in 0..<lh { for x in 0..<lw {
        let px = Double(x) + 0.5, py = Double(y) + 0.5, i = y * lw + x, n = Int(labels[i])
        var hand = false, grip = false, behind = false
        for z in zones {
            let dx = z.bx - z.ax, dy = z.by - z.ay, len2 = dx * dx + dy * dy, qx = px - z.ax, qy = py - z.ay
            let raw = len2 > 0 ? (qx * dx + qy * dy) / len2 : 0
            let t = max(0, min(1, raw))
            let ex = qx - t * dx, ey = qy - t * dy, d2 = ex * ex + ey * ey, g = z.r * DESK_SIDES_GRIP
            let arm = palm > 0 && z.forearm
            if !arm && d2 <= g * g { grip = true }
            if arm && raw > behindT { behind = true }
            if d2 <= z.r * z.r { hand = true; break }
        }
        if hand { inHand[i] = 1 } else { notHand += 1; if n != 0 { left[n] += 1 }; if behind { back[i] = 1 } }
        if grip && n != 0 { touches[n] = true }
        if n != 0 { if x < ix0[n] { ix0[n] = x }; if x > ix1[n] { ix1[n] = x }; if y < iy0[n] { iy0[n] = y }; if y > iy1[n] { iy1[n] = y } }
        if palm > 0 && !hand && !behind {
            let differs = picture && abs(Int(now[i]) - Int(before[i])) > DESK_NEW_TOL
            if n != 0 { give[n] += 1; if grip { giveGrip[n] += 1 }; if differs { giveNew[n] += 1 } } else { bg += 1; if differs { bgNew += 1 } }
        }
    } }
    var use = [Bool](repeating: false, count: 256), candidates: [Int] = []
    for n in 1..<256 where touches[n] {
        let desk = palm > 0 ? (notHand > 0 && Double(left[n]) >= DESK_SIDES_SURFACE * Double(notHand)) : (ix0[n] <= 0 && iy0[n] <= 0 && ix1[n] >= lw - 1 && iy1[n] >= lh - 1)
        if desk { continue }
        // (with `palm`, an instance that would give nothing is all hand: used as before, for the hand's share, never judged)
        if palm > 0 && give[n] > 0 { candidates.append(n) } else { use[n] = true; out.instances += 1 }
    }
    var newUsed = 0
    if palm > 0 {
        // v6.8.8 D2: what is new at the hand, when the picture with no hand is there and trusted; else the one instance most inside the grip
        out.newPicture = picture
        if picture && bg > 0 { out.newGuard = (Double(bgNew) / Double(bg) * 100).rounded() / 100 }
        out.newTrusted = picture && Double(bg) >= DESK_NEW_GUARD_MIN * Double(lw * lh) && Double(bgNew) <= DESK_NEW_GUARD * Double(bg)
        if out.newTrusted {
            for n in candidates {
                let share = give[n] > 0 ? Double(giveNew[n]) / Double(give[n]) : 0
                if share > DESK_NEW_MOST { use[n] = true; out.instances += 1; newUsed += 1; out.newShares.append((share * 100).rounded() / 100) } else { out.newRefused += 1 }
            }
        } else if var best = candidates.first {
            let least = DESK_HELD_MIN_PALM2 * palm * palm
            func rank(_ n: Int) -> (Int, Double, Int) { (Double(give[n]) * s * s >= least ? 1 : 0, give[n] > 0 ? Double(giveGrip[n]) / Double(give[n]) : 0, giveGrip[n]) }
            for n in candidates.dropFirst() { let a = rank(n), b = rank(best); if a.0 > b.0 || (a.0 == b.0 && (a.1 > b.1 || (a.1 == b.1 && a.2 > b.2))) { best = n } }
            use[best] = true; out.instances += 1; newUsed = 1; out.newFallback = true
        }
    }
    var keep = [UInt8](repeating: 0, count: lw * lh), x0 = lw, y0 = lh, x1 = -1, y1 = -1, all = 0, trimmed = 0
    for y in 0..<lh { for x in 0..<lw {
        let i = y * lw + x
        guard use[Int(labels[i])] else { continue }
        all += 1
        if back[i] != 0 { trimmed += 1; continue }
        if inHand[i] == 0 { keep[i] = 1; out.count += 1; if x < x0 { x0 = x }; if x > x1 { x1 = x }; if y < y0 { y0 = y }; if y > y1 { y1 = y } }
    } }
    out.keep = keep
    // the hand's share of what is at the hand (what was trimmed behind the wrist is neither hand nor object)
    if all - trimmed > 0 { out.handShare = (Double(all - trimmed - out.count) / Double(all - trimmed) * 100).rounded() / 100 }
    if palm > 0 && out.count + trimmed > 0 { out.behindShare = (Double(trimmed) / Double(out.count + trimmed) * 100).rounded() / 100 }
    let area = Double(out.count) * s * s
    out.area = area
    out.ratio = restArea > 0 ? (area / restArea * 100).rounded() / 100 : -1
    if out.newTrusted && out.newRefused > 0 && newUsed == 0 { out.reason = "nothing-new"; return out }
    if out.instances == 0 { out.reason = "no-foreground"; return out }
    if out.count > 0 { out.x0 = x0; out.y0 = y0; out.x1 = x1 + 1; out.y1 = y1 + 1 }
    let short = Double(min(out.x1 - out.x0, out.y1 - out.y0)) * s
    let lo = palm > 0 ? DESK_HELD_MIN_PALM2 * palm * palm : restArea * DESK_SIDES_AREA_MIN, hi = palm > 0 ? DESK_HELD_MAX_PALM2 * palm * palm : restArea * DESK_SIDES_AREA_MAX
    if palm > 0 { out.palms = (area / (palm * palm) * 100).rounded() / 100 }
    if area < lo { out.reason = Double(all) * s * s >= lo ? "only-hand" : "too-small" }
    else if area > hi { out.reason = "too-big" }
    else if short < (palm > 0 ? DESK_HELD_SLIVER_PALMS * palm : DESK_SIDES_SLIVER) { out.reason = "sliver" }
    else { out.found = true }
    return out
}

/// v6.8.8 D0, measurement only (the Desk Lab's measuring switch; nothing the Desk Lab decides reads it). The same cut as
/// deskSideCut, counted step by step, with the hand taken away either by the capsules (`handMask` nil: then `reason`,
/// `kept` and `ratio` equal deskSideCut's `reason`, `found` and `ratio`) or by a mask (lw*lh, non-zero = the hand: Apple's
/// person mask in DeskVision.swift deskMeasureSide). The grip is always the capsules widened. `instances`: instances in
/// the grid; `grip`: those reaching the grip; `spanning`: of those, the ones whose box spans the whole grid (skipped as
/// the desk); `largestHandShare`: the share of the largest instance's pixels inside the capsules, 2 places (-1 with no
/// instance). A grid or mask of the wrong size is "no-mask". Mirrored by desk-memory.mjs deskSideMeasure.
/// v6.8.8 D1: `spanShare` = the share of the whole grid the largest instance skipped as the desk fills, 2 places (-1 when
/// none was skipped): near 1 it is a surface, low it is something thin that only reaches the four edges.
/// (`ratio` stays the kept area against the area at rest). `palm` as in deskSideCut: over 0 the new cut, 0 the
/// old one. `surface`: instances in the grip the new desk rule would skip (counted either way); `palms` as in DeskSideCut.
struct DeskSideMeasure { var instances = 0; var grip = 0; var spanning = 0; var surface = 0; var largestHandShare = -1.0; var spanShare = -1.0; var kept = false; var reason = ""; var ratio = -1.0; var palms = -1.0 }
func deskSideMeasure(labels: [UInt8], width lw: Int, height lh: Int, zones: [DeskZone], restArea: Double, gridPerLabel s: Double, handMask: [UInt8]?, palm: Double = 0) -> DeskSideMeasure {
    var out = DeskSideMeasure()
    guard lw > 0, lh > 0, labels.count == lw * lh, (handMask?.count ?? lw * lh) == lw * lh else { out.reason = "no-mask"; return out }
    var inCaps = [UInt8](repeating: 0, count: lw * lh), touches = [Bool](repeating: false, count: 256)
    var back = [UInt8](repeating: 0, count: lw * lh)
    let behindT = DESK_HELD_BEHIND_PALMS / DESK_FOREARM_LENGTH_PALMS
    var pixels = [Int](repeating: 0, count: 256), capsPixels = [Int](repeating: 0, count: 256), notHand = 0
    var ix0 = [Int](repeating: lw, count: 256), iy0 = [Int](repeating: lh, count: 256), ix1 = [Int](repeating: -1, count: 256), iy1 = [Int](repeating: -1, count: 256)
    for y in 0..<lh { for x in 0..<lw {
        let px = Double(x) + 0.5, py = Double(y) + 0.5, i = y * lw + x, n = Int(labels[i])
        var hand = false, grip = false, behind = false
        for z in zones {
            let dx = z.bx - z.ax, dy = z.by - z.ay, len2 = dx * dx + dy * dy, qx = px - z.ax, qy = py - z.ay
            let raw = len2 > 0 ? (qx * dx + qy * dy) / len2 : 0
            let t = max(0, min(1, raw))
            let ex = qx - t * dx, ey = qy - t * dy, d2 = ex * ex + ey * ey, g = z.r * DESK_SIDES_GRIP
            let arm = palm > 0 && z.forearm
            if !arm && d2 <= g * g { grip = true }
            if arm && raw > behindT { behind = true }
            if d2 <= z.r * z.r { hand = true; break }
        }
        if hand { inCaps[i] = 1 } else { notHand += 1; if behind { back[i] = 1 } }
        if grip && n != 0 { touches[n] = true }
        if n != 0 { pixels[n] += 1; if hand { capsPixels[n] += 1 }; if x < ix0[n] { ix0[n] = x }; if x > ix1[n] { ix1[n] = x }; if y < iy0[n] { iy0[n] = y }; if y > iy1[n] { iy1[n] = y } }
    } }
    var largest = 0
    for n in 1..<256 where pixels[n] > 0 { out.instances += 1; if largest == 0 || pixels[n] > pixels[largest] { largest = n } }
    if largest > 0 { out.largestHandShare = (Double(capsPixels[largest]) / Double(pixels[largest]) * 100).rounded() / 100 }
    var use = [Bool](repeating: false, count: 256), used = 0, spanPixels = 0
    for n in 1..<256 where touches[n] {
        out.grip += 1
        let spans = ix0[n] <= 0 && iy0[n] <= 0 && ix1[n] >= lw - 1 && iy1[n] >= lh - 1
        let desk = notHand > 0 && Double(pixels[n] - capsPixels[n]) >= DESK_SIDES_SURFACE * Double(notHand)
        if spans { out.spanning += 1; spanPixels = max(spanPixels, pixels[n]) }
        if desk { out.surface += 1 }
        if !(palm > 0 ? desk : spans) { use[n] = true; used += 1 }
    }
    if out.spanning > 0 { out.spanShare = (Double(spanPixels) / Double(lw * lh) * 100).rounded() / 100 }
    let mask = handMask ?? inCaps
    var count = 0, all = 0, x0 = lw, y0 = lh, x1 = -1, y1 = -1
    for y in 0..<lh { for x in 0..<lw {
        let i = y * lw + x
        guard use[Int(labels[i])] else { continue }
        all += 1
        if back[i] != 0 { continue }
        if mask[i] == 0 { count += 1; if x < x0 { x0 = x }; if x > x1 { x1 = x }; if y < y0 { y0 = y }; if y > y1 { y1 = y } }
    } }
    let area = Double(count) * s * s
    out.ratio = restArea > 0 ? (area / restArea * 100).rounded() / 100 : -1
    if used == 0 { out.reason = "no-foreground"; return out }
    let bw = count > 0 ? x1 + 1 - x0 : 0, bh = count > 0 ? y1 + 1 - y0 : 0
    let short = Double(min(bw, bh)) * s
    let lo = palm > 0 ? DESK_HELD_MIN_PALM2 * palm * palm : restArea * DESK_SIDES_AREA_MIN, hi = palm > 0 ? DESK_HELD_MAX_PALM2 * palm * palm : restArea * DESK_SIDES_AREA_MAX
    if palm > 0 { out.palms = (area / (palm * palm) * 100).rounded() / 100 }
    if area < lo { out.reason = Double(all) * s * s >= lo ? "only-hand" : "too-small" }
    else if area > hi { out.reason = "too-big" }
    else if short < (palm > 0 ? DESK_HELD_SLIVER_PALMS * palm : DESK_SIDES_SLIVER) { out.reason = "sliver" }
    else { out.kept = true }
    return out
}

// ── clips (D9): what desk memory saw, so it can run again on a saved clip ──
// "LDC1", u32 header length, header JSON { w, h, corners, count }, then per frame: f64 t (ms), u32 hands length,
// hands JSON (the joints message's hands), w*h brightness bytes. Little-endian. Brightness grid and joints only.
struct DeskClipFrame { let t: Double; let hands: [[String: [Double]]]; let handsJSON: Data; let luma: [UInt8] }
struct DeskClip { let w: Int; let h: Int; let corners: [DeskPoint]; let frames: [DeskClipFrame] }

func deskClipHeader(width: Int, height: Int, corners: [DeskPoint], count: Int) -> Data {
    let header = (try? JSONSerialization.data(withJSONObject: ["w": width, "h": height, "corners": corners.map { [$0.x, $0.y] }, "count": count] as [String: Any])) ?? Data()
    var out = Data("LDC1".utf8)
    var n = UInt32(header.count).littleEndian
    withUnsafeBytes(of: &n) { out.append(contentsOf: $0) }
    out.append(header)
    return out
}
func deskClipFrame(t: Double, handsJSON: Data, luma: [UInt8]) -> Data {
    var out = Data()
    var bits = t.bitPattern.littleEndian
    withUnsafeBytes(of: &bits) { out.append(contentsOf: $0) }
    var n = UInt32(handsJSON.count).littleEndian
    withUnsafeBytes(of: &n) { out.append(contentsOf: $0) }
    out.append(handsJSON); out.append(contentsOf: luma)
    return out
}
func deskHandsFromJSON(_ data: Data) -> [[String: [Double]]] {
    guard let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else { return [] }
    return list.map { hand in
        var joints: [String: [Double]] = [:]
        for (name, value) in (hand["joints"] as? [String: Any]) ?? [:] { if let v = value as? [NSNumber] { joints[name] = v.map { $0.doubleValue } } }
        return joints
    }
}
func deskDecodeClip(_ data: Data) -> DeskClip? {
    let bytes = [UInt8](data)
    guard bytes.count >= 8, bytes[0] == 0x4C, bytes[1] == 0x44, bytes[2] == 0x43, bytes[3] == 0x31 else { return nil }
    func u32(_ at: Int) -> Int { Int(bytes[at]) | Int(bytes[at + 1]) << 8 | Int(bytes[at + 2]) << 16 | Int(bytes[at + 3]) << 24 }
    let hl = u32(4)
    guard 8 + hl <= bytes.count, let header = (try? JSONSerialization.jsonObject(with: Data(bytes[8..<(8 + hl)]))) as? [String: Any],
          let w = (header["w"] as? NSNumber)?.intValue, let h = (header["h"] as? NSNumber)?.intValue, w > 0, h > 0 else { return nil }
    let corners = ((header["corners"] as? [[NSNumber]]) ?? []).filter { $0.count >= 2 }.map { DeskPoint(x: $0[0].doubleValue, y: $0[1].doubleValue) }
    var frames: [DeskClipFrame] = [], at = 8 + hl
    let n = w * h
    while at + 12 <= bytes.count {
        var bits: UInt64 = 0
        for k in 0..<8 { bits |= UInt64(bytes[at + k]) << (8 * UInt64(k)) }
        let hn = u32(at + 8); at += 12
        if at + hn + n > bytes.count { break }
        let handsJSON = Data(bytes[at..<(at + hn)]); at += hn
        frames.append(DeskClipFrame(t: Double(bitPattern: bits), hands: deskHandsFromJSON(handsJSON), handsJSON: handsJSON, luma: Array(bytes[at..<(at + n)]))); at += n
    }
    return DeskClip(w: w, h: h, corners: corners, frames: frames)
}
/// Run desk memory over a clip: one line per event and a last line of numbers (the same lines desk-memory.mjs prints).
func deskReplayLines(_ clip: DeskClip) -> [String] {
    let m = DeskMemory(width: clip.w, height: clip.h, corners: clip.corners)
    var lines: [String] = [], relearns = 0, noise = 0.0, watching = 0
    for f in clip.frames {
        let r = m.step(f.luma, tMs: f.t, zones: deskHandZones(f.hands, width: clip.w, height: clip.h))
        if r.relearned { relearns += 1 }
        if r.state == "watching" { watching += 1 }
        noise = r.noise
        for e in r.events { lines.append("E \(e.kind) \(Int(e.t.rounded())) \(e.x0) \(e.y0) \(e.x1) \(e.y1) \(e.cells) \(e.live) \(e.ref)\(e.edge ? " edge" : "")") }
    }
    lines.append("N \(Int((noise * 10000).rounded())) R \(relearns) F \(clip.frames.count) W \(watching) M \(m.maskCells)")
    return lines
}
/// Run the capture tracker over a clip's hands: one line per try (its time, the views after it, whether a hand is
/// followed after it, how often the followed hand was lost) and a last line (views, tries, capturing, following, lost).
/// A hand "holds something" here when its palm centre is in the upper 0.6 of the grid, before `holdsUntil` ms; the hand
/// tried is deskHeldPick's; try number `missTry` keeps nothing. The same lines desk-memory.mjs prints.
func deskHeldLines(_ clip: DeskClip, holdsUntil: Double = Double.infinity, missTry: Int = 2) -> [String] {
    var lines: [String] = []
    guard let first = clip.frames.first else { return ["Z 0 0 false false 0"] }
    let s = DeskHeld(object: DESK_HELD_ID_MIN + 1, tMs: first.t)
    for f in clip.frames {
        if s.feed(f.hands, width: clip.w, height: clip.h, tMs: f.t) {
            s.tried(tMs: f.t)
            let held = s.hands.map { f.t < holdsUntil && $0.y < Double(clip.h) * 0.6 }, i = deskHeldPick(held: held, palms: s.hands.map { $0.palm })
            let p = s.hands[i], holds = held[i]
            s.done(added: holds && s.tries != missTry, held: holds, x: p.x, y: p.y)
            lines.append("T \(Int(f.t.rounded())) \(s.views) \(s.following) \(s.lost)")
        }
    }
    lines.append("Z \(s.views) \(s.tries) \(s.capturing) \(s.following) \(s.lost)")
    return lines
}
