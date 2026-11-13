// v6.8.7.3 D7 — the replicator's cut-out plan on fixture stills (label grids drawn here; Vision itself runs on the Mac).
import Foundation

var failures: [String] = []
func check(_ ok: Bool, _ what: String) { if !ok { failures.append(what) } }
let W = 200, H = 150
func grid(_ draw: (Int, Int) -> UInt8) -> [UInt8] { var g = [UInt8](repeating: 0, count: W * H); for y in 0..<H { for x in 0..<W { g[y * W + x] = draw(x, y) } }; return g }
// A hand coming in from the bottom: a palm line and four finger bones reaching up to y = 70.
let hand: [CutoutSegment] = [CutoutSegment(ax: 100, ay: 149, bx: 100, by: 110)] + [80.0, 93, 107, 120].map { CutoutSegment(ax: 100, ay: 110, bx: $0, by: 70) }
let inHand: (Int, Int) -> Bool = { x, y in cutoutBrush(width: W, height: H, segments: hand, radius: 9)[y * W + x] }
let handPixels = cutoutBrush(width: W, height: H, segments: hand, radius: 9)

// 1. An object (instance 2) held above the fingers, the hand its own instance (1), a mug on the desk far away (3).
let held = grid { x, y in handPixels[y * W + x] ? 1 : (x >= 70 && x < 130 && y >= 30 && y < 78) ? 2 : (x >= 160 && x < 190 && y >= 100 && y < 140) ? 3 : 0 }
let a = planCutout(width: W, height: H, labels: held, hands: [hand], boneRadius: 9)
check(a.found, "held object found (\(a.reason ?? "ok"))")
check(a.instances == [2], "the instance touching the hand is chosen, not the hand or the mug: \(a.instances)")
check(a.x == 70 && a.y == 30 && a.width == 60, "bounding box of the object: \(a.x),\(a.y) \(a.width)x\(a.height)")
check(!a.keep[120 * W + 100], "the hand is trimmed away")
check(a.keep[40 * W + 100], "the object is kept")
check(!a.keep[120 * W + 175], "the mug on the desk is not part of it")

// 2. Hand and object as ONE instance (Vision often merges them): the hand is trimmed along its bones, the object stays.
let merged = grid { x, y in (handPixels[y * W + x] || (x >= 70 && x < 130 && y >= 30 && y < 78)) ? 1 : 0 }
let b = planCutout(width: W, height: H, labels: merged, hands: [hand], boneRadius: 9)
check(b.found && b.instances == [1], "merged instance found")
check(!b.keep[130 * W + 100] && b.keep[40 * W + 100], "merged: palm trimmed, object kept")
check(b.y == 30, "merged: the box starts at the object's top: \(b.y)")

// 3. Nothing in hand: only the hand is foreground.
let bare = grid { x, y in handPixels[y * W + x] ? 1 : 0 }
let c = planCutout(width: W, height: H, labels: bare, hands: [hand], boneRadius: 9)
check(!c.found, "an empty hand lifts nothing (\(c.reason ?? "found"))")

// 4. An object on the desk that no hand touches.
let apart = grid { x, y in handPixels[y * W + x] ? 1 : (x >= 5 && x < 40 && y >= 5 && y < 40) ? 2 : 0 }
let d = planCutout(width: W, height: H, labels: apart, hands: [hand], boneRadius: 9)
check(!d.found && d.reason == "only-the-hand" || d.reason == "no-object-near-hand", "an object out of reach is not lifted (\(d.reason ?? "found"))")

// 5. No hand in the still at all.
let e = planCutout(width: W, height: H, labels: held, hands: [], boneRadius: 9)
check(!e.found && e.reason == "no-hand", "no hand, no lift")
_ = inHand

if failures.isEmpty { print("OK 5 cases") } else { print("FAIL " + failures.joined(separator: " | ")); exit(1) }
