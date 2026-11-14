// LocAI v6.8.7.3 D6 — the Desk Lab's adaptive analysis rate (Foundation only, so a Swift simulation can compile it alone).
// The camera delivers frames at its own rate; HandPoseModule analyses only some: 5 a second while no hand is in view, 15
// while one is. A hand in one analysed frame switches up at once; no hand for `downAfterMs` switches down. Frames are
// dropped by timestamp with a small tolerance, so a 30-a-second camera gives a steady 15 rather than 10.
// v6.8.7.3 Desk Lab rework (D8): 30 a second while a hand is moving, back to 15 half a second after it rests.
// Mirrored by scripts/tai-native/analysis-rate.mjs (the fixture twin); tests/live-session/v6873-desk-rate-swift.ts runs both.
import Foundation

let ANALYSIS_IDLE_FPS = 5.0
let ANALYSIS_HAND_FPS = 15.0
let ANALYSIS_MOVING_FPS = 30.0
let ANALYSIS_DOWN_AFTER_MS = 1000.0
let ANALYSIS_STILL_AFTER_MS = 500.0
let ANALYSIS_TOLERANCE = 0.15

struct AnalysisRate {
    let idleFps: Double
    let handFps: Double
    let movingFps: Double
    private(set) var fps: Double
    private var lastAdmitMs = -Double.infinity
    private var lastHandMs = -Double.infinity
    private var lastMovingMs = -Double.infinity

    init(maxFps: Double = ANALYSIS_HAND_FPS) {
        handFps = max(1, min(ANALYSIS_HAND_FPS, maxFps))
        movingFps = max(handFps, min(ANALYSIS_MOVING_FPS, maxFps))
        idleFps = min(ANALYSIS_IDLE_FPS, handFps)
        fps = idleFps
    }

    /// Should the frame captured at `nowMs` be analysed?
    mutating func admit(_ nowMs: Double) -> Bool {
        if nowMs - lastAdmitMs < (1000 / fps) * (1 - ANALYSIS_TOLERANCE) { return false }
        lastAdmitMs = nowMs
        return true
    }

    /// After an analysed frame: how many hands it held, and whether one of them moved since the frame before
    /// (v6.8.7.3 Desk Lab rework D8: 30 a second while a hand is moving, when `maxFps` allows). `cool` false (the Mac's
    /// thermal state isn't nominal) holds the rate at the resting hand's. Returns the rate now in force.
    @discardableResult
    mutating func observe(hands: Int, nowMs: Double, moving: Bool = false, cool: Bool = true) -> Double {
        if hands > 0 {
            lastHandMs = nowMs
            if moving { lastMovingMs = nowMs }
            fps = cool && nowMs - lastMovingMs < ANALYSIS_STILL_AFTER_MS ? movingFps : handFps
        }
        else if fps != idleFps && nowMs - lastHandMs >= ANALYSIS_DOWN_AFTER_MS { fps = idleFps }
        return fps
    }
}
