// LocAI v6.8.6 owner-Mac round 3 — where a window sits among the displays. FOUNDATION ONLY: compiled and checked by
// the Linux simulation (scripts/tai-native/screen-geometry-sim.mjs), used by ImageSources.swift.
//
// Capturing the iPhone Mirroring window with SCContentFilter(desktopIndependentWindow:) aborted LocAI Senses inside
// SkyLight (SLSGetDisplaysWithRect → __assert_rtn, owner's crash report 2026-10-27). That is an assertion in Apple's
// code, not a Swift error, so it cannot be caught. LocAI now works out the display itself, refuses a window that is not
// on one, and captures the iPhone Mirroring window as "that display, only this window", cropped to the window's frame.
import Foundation

/// The display (an index into `displays`) holding most of `window`, or nil when the window is not a finite, non-empty
/// rectangle on any display. Rects are global points with a top-left origin (SCWindow.frame / SCDisplay.frame).
func displayIndexHolding(window: CGRect, displays: [CGRect]) -> Int? {
    guard [window.minX, window.minY, window.width, window.height].allSatisfy({ $0.isFinite }), window.width >= 1, window.height >= 1 else { return nil }
    var best: (index: Int, area: CGFloat)? = nil
    for (i, d) in displays.enumerated() {
        let r = window.intersection(d)
        guard !r.isNull, r.width > 0, r.height > 0 else { continue }
        let area = r.width * r.height
        if best == nil || area > best!.area { best = (i, area) }
    }
    return best?.index
}

/// The window's visible part in that display's own points (the capture's sourceRect), or nil when none of it is there.
func windowCropOnDisplay(window: CGRect, display: CGRect) -> CGRect? {
    let r = window.intersection(display)
    guard !r.isNull, r.width >= 1, r.height >= 1 else { return nil }
    return CGRect(x: r.minX - display.minX, y: r.minY - display.minY, width: r.width, height: r.height)
}

/// Among several windows of one app (iPhone Mirroring may own more than one), the one to offer: the largest that is
/// on a display. Nil when none is.
func preferredWindowIndex(frames: [CGRect], displays: [CGRect]) -> Int? {
    frames.indices.filter { displayIndexHolding(window: frames[$0], displays: displays) != nil }
        .max { frames[$0].width * frames[$0].height < frames[$1].width * frames[$1].height }
}
