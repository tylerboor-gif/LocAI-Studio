// LocAI v6.8.6 owner-Mac round 3 — Linux simulation of Senses/ScreenGeometry.swift (assembled by
// scripts/tai-native/screen-geometry-sim.mjs). Global points, top-left origin, as SCWindow.frame / SCDisplay.frame.
// Grid modernization (2026-11-17): with Apple Swift 6.4.2 and the Command Line Tools (the sandbox Mac), this top-level
// driver does not see CoreGraphics' CGRect initializers through Foundation: every CGRect(x:y:width:height:) and
// CGRect.null was rejected ("argument passed to call that takes no arguments"), and with `import CoreGraphics` the
// same line was accepted (screen-geometry diagnostic run 44171154867). Linux has no CoreGraphics module, hence the check.
#if canImport(CoreGraphics)
import CoreGraphics
#endif

func emit(_ o: [String: Any]) { let d = try! JSONSerialization.data(withJSONObject: o, options: [.sortedKeys]); print(String(decoding: d, as: UTF8.self)) }
func row(_ id: String, _ ok: Bool, _ extra: [String: Any] = [:]) { var r = extra; r["scenario"] = id; r["correct"] = ok; emit(r) }
let main = CGRect(x: 0, y: 0, width: 3440, height: 1440), left = CGRect(x: -1920, y: 200, width: 1920, height: 1080)
let displays = [main, left]

row("G1-window-on-a-display", displayIndexHolding(window: CGRect(x: 100, y: 100, width: 400, height: 860), displays: displays) == 0
    && displayIndexHolding(window: CGRect(x: -1500, y: 300, width: 400, height: 860), displays: displays) == 1)
row("G2-straddling-picks-the-larger-share", displayIndexHolding(window: CGRect(x: -100, y: 300, width: 400, height: 500), displays: displays) == 0
    && displayIndexHolding(window: CGRect(x: -300, y: 300, width: 400, height: 500), displays: displays) == 1)
row("G3-off-display-or-invalid-is-refused", displayIndexHolding(window: CGRect(x: 5000, y: 5000, width: 400, height: 800), displays: displays) == nil
    && displayIndexHolding(window: CGRect(x: 0, y: 0, width: 0, height: 0), displays: displays) == nil
    && displayIndexHolding(window: CGRect(x: CGFloat.infinity, y: 0, width: 400, height: 800), displays: displays) == nil
    && displayIndexHolding(window: CGRect.null, displays: displays) == nil
    && displayIndexHolding(window: CGRect(x: 0, y: 0, width: CGFloat.nan, height: 10), displays: displays) == nil
    && displayIndexHolding(window: CGRect(x: 100, y: 100, width: 400, height: 800), displays: []) == nil)
let crop = windowCropOnDisplay(window: CGRect(x: -1500, y: 300, width: 400, height: 860), display: left)
let edge = windowCropOnDisplay(window: CGRect(x: 3300, y: 100, width: 400, height: 800), display: main)
row("G4-crop-in-display-points", crop == CGRect(x: 420, y: 100, width: 400, height: 860) && edge == CGRect(x: 3300, y: 100, width: 140, height: 800)
    && windowCropOnDisplay(window: CGRect(x: 5000, y: 0, width: 10, height: 10), display: main) == nil, ["crop": "\(String(describing: crop))"])
row("G5-preferred-mirroring-window", preferredWindowIndex(frames: [CGRect(x: 9000, y: 0, width: 900, height: 900), CGRect(x: 10, y: 10, width: 100, height: 80), CGRect(x: 50, y: 50, width: 420, height: 900)], displays: displays) == 2
    && preferredWindowIndex(frames: [CGRect(x: 9000, y: 0, width: 900, height: 900)], displays: displays) == nil)
