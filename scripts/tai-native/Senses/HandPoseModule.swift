// LocAI v6.8.6.6 Gate 6 — module "handPose" in LocAI Senses.app: the Desk Lab's hand tracking (Test Lab). Ty's workbench
// for Apple Vision's hand-pose detection, ahead of a projected desk workspace. It is NOT TAI watching: only the owner's
// Start click (a per-use `desk-lab` grant, purpose set by the launcher) opens a run, and TAI has no route to it.
//   track  {deviceId, fps ≤ 30, preview?, desk?, purpose}: runs VNDetectHumanHandPoseRequest (up to 2 hands, 21
//          joints each) on live frames from the chosen camera and streams, per analyzed frame, the joints only (normalized
//          to the camera frame, top-left origin), confidences, analysis time, capture-to-send delay, this process's CPU use
//          and the analysis rate in force. Ends on cancel (Stop / leaving the page / hidden tab), when the screen locks,
//          when the camera disconnects (never switching to another one), or at the call's deadline.
// v6.8.7.3 D6 (smooth first): no picture in the stream. The page shows the camera with the browser's own live video and
// draws these joints over it. Analysis is adaptive (AnalysisRate.swift): 5 frames a second with no hand in view, 15 with
// one; frames are dropped in the capture delegate by timestamp, before any work. Only when the page can't open the camera
// itself does it ask for `preview: true`: then a low-quality preview JPEG (480 px, about 12 a second) is overwritten in
// place in the 0700 exchange directory (`desk-preview.jpg`, written through a temp file and renamed), which the launcher
// serves to the page as raw bytes. Both files are deleted when the run ends. Nothing else is written; nothing is kept.
// v6.8.7.3 Desk Lab rework (D1–D3, D8, D9): with a marked work area (`desk.corners`) every analysed frame also goes, as a
// small brightness grid, through desk memory (DeskMemory.swift): the frame's message then carries `desk` (state, noise,
// and the events: something appeared, was removed or changed, with its outline). For each event Apple's foreground
// instance mask looks at that part of the picture only and a second message `deskObject` says whether it agrees; the
// object's picture, taken at rest, is held in memory for the lift (DeskVision.swift). Analysis runs 30 times a second
// while a hand moves, 15 at rest, 5 with none, and no faster than 15 when the Mac isn't cool.
// Capture from the hand (v6.8.8 D1R; it replaces D5 "more sides" and the D1 tracker a "removed" event started): the Desk
// Lab starts one with `desk {do: "capture", on: true, from: "hand"}`. It needs no work area, no desk memory and no
// "removed" event, and no desk event, relearn or new work area ends or replaces it: only `capture` with on false, or the
// end of the run. While it is on (DeskHeld in DeskMemory.swift) views are cut from the part of the picture around the
// hand that holds something (deskFindSide, sized in palm lengths) and held in memory like the at-rest pictures; each try
// sends `deskSide` {object (the capture's own id, 300001 on), side, n, found, held, following, hands, width, height,
// bytes, and when found is false: reason}; each analysed frame carries `held` {object, following, lost, views}. A try
// that finds nothing adds nothing. Forgotten at Stop.
// v6.8.8 D2: the module keeps the last analysed frame with no hand in it (at most once a second, with or without a work
// area, never cleared by desk events, memory only) and the cut keeps only instances that are new against it
// (DeskMemory.swift DESK_NEW_TOL); `deskSide` also carries newPicture, newTrusted, newGuard, newShares, newRefused,
// newFallback (numbers and flags).
// v6.8.8 D0 (measurement only): with `desk.measure: true` on the track call (the Desk Lab's measuring switch, off by
// default) each try is also measured four ways after its own `deskSide` message, and one `deskSideMeasure` message
// follows with numbers and reason codes only (DeskVision.swift deskMeasureSide). Without it nothing here changes.
//   desk   {do: corners | relearn | point | capture | snapshot | clip, …}  acts on the running track: mark the work area again,
//          learn the desk again, find what Ty points at, report what desk memory sees now (grids at analysis size, for
//          "Save what the Desk Lab saw"), or record ten seconds of brightness grids and joints to one file in the
//          exchange directory, which the launcher moves to the Desk Lab's debug folder.
//   replay {file}  plays such a clip from the exchange directory through desk memory as if it were the camera (no
//          camera opens, no pictures are made).
// VERIFY on the owner's Mac (macOS 26): Desk View and the built-in camera both stream; the camera indicator turns off on
// every end; `com.apple.screenIsLocked` ends the run.
import AVFoundation
import AppKit
import Foundation
import Vision

let DESK_LAB_PURPOSE = "desk-lab"
let DESK_PREVIEW_FILE = "desk-preview.jpg"
let DESK_PREVIEW_TEMP = "desk-preview.tmp"
let DESK_PREVIEW_MAX_SIDE = 480
let DESK_PREVIEW_QUALITY = 0.5
let DESK_PREVIEW_GAP_MS = 80.0
/// v6.8.8 D2: the picture of the scene with no hand in it (what a capture's cut compares the hand's surroundings with,
/// DeskMemory.swift DESK_NEW_TOL) is refreshed at most this often.
let DESK_EMPTY_GAP_MS = 1000.0
let DESK_CLIP_FILE = "desk-clip.ldc"
let DESK_CLIP_MAX_SECONDS = 12.0
let DESK_POINT_CROP_SHARE = 0.3
let DESK_REGION_PAD = 0.2
let HAND_JOINTS: [(VNHumanHandPoseObservation.JointName, String)] = [
    (.wrist, "wrist"), (.thumbCMC, "thumbCMC"), (.thumbMP, "thumbMP"), (.thumbIP, "thumbIP"), (.thumbTip, "thumbTip"),
    (.indexMCP, "indexMCP"), (.indexPIP, "indexPIP"), (.indexDIP, "indexDIP"), (.indexTip, "indexTip"),
    (.middleMCP, "middleMCP"), (.middlePIP, "middlePIP"), (.middleDIP, "middleDIP"), (.middleTip, "middleTip"),
    (.ringMCP, "ringMCP"), (.ringPIP, "ringPIP"), (.ringDIP, "ringDIP"), (.ringTip, "ringTip"),
    (.littleMCP, "littleMCP"), (.littlePIP, "littlePIP"), (.littleDIP, "littleDIP"), (.littleTip, "littleTip"),
]

/// Process CPU use (user + system) since the previous sample, as a percentage of one core.
final class CPUMeter {
    private var lastCPU = 0.0, lastWall = 0.0
    func sample() -> Double {
        var u = rusage(); getrusage(RUSAGE_SELF, &u)
        let cpu = Double(u.ru_utime.tv_sec + u.ru_stime.tv_sec) + Double(u.ru_utime.tv_usec + u.ru_stime.tv_usec) / 1e6
        let wall = Date().timeIntervalSince1970
        defer { lastCPU = cpu; lastWall = wall }
        guard lastWall > 0, wall > lastWall else { return 0 }
        return max(0, (cpu - lastCPU) / (wall - lastWall) * 100)
    }
}

/// The work area's corners from a call's arguments: four [x, y] pairs, 0–1 of the frame.
func deskCorners(_ value: Any?) -> [DeskPoint]? {
    guard let list = value as? [[NSNumber]], list.count == 4, list.allSatisfy({ $0.count >= 2 }) else { return nil }
    let pts = list.map { DeskPoint(x: $0[0].doubleValue, y: $0[1].doubleValue) }
    return pts.allSatisfy({ $0.x.isFinite && $0.y.isFinite && $0.x >= -0.2 && $0.x <= 1.2 && $0.y >= -0.2 && $0.y <= 1.2 }) ? pts : nil
}
func deskRound4(_ x: Double) -> Double { (x * 10000).rounded() / 10000 }
/// One desk memory event as the page gets it (0–1 of the frame, top-left origin).
func deskEventInfo(_ e: DeskEvent, gridWidth gw: Int, gridHeight gh: Int) -> [String: Any] {
    ["id": e.id, "kind": e.kind, "box": ["x": deskRound4(Double(e.x0) / Double(gw)), "y": deskRound4(Double(e.y0) / Double(gh)), "w": deskRound4(Double(e.x1 - e.x0) / Double(gw)), "h": deskRound4(Double(e.y1 - e.y0) / Double(gh))],
     "outline": e.hull.map { [deskRound4(($0.x + 0.5) / Double(gw)), deskRound4(($0.y + 0.5) / Double(gh))] }, "share": deskRound4(e.share), "cells": e.cells, "live": e.live, "ref": e.ref, "edge": e.edge]
}
func deskStatusInfo(_ r: DeskStep, events: [[String: Any]]) -> [String: Any] {
    ["state": r.state, "noise": deskRound4(r.noise), "changed": deskRound4(r.changedShare), "recalibrate": r.suggestRecalibrate, "relearned": r.relearned, "events": events]
}

final class HandTracker: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let session = AVCaptureSession()
    private let output = AVCaptureVideoDataOutput()
    private let queue = DispatchQueue(label: "locai.senses.handpose")
    private let visionQueue = DispatchQueue(label: "locai.senses.deskvision")
    private let request: VNDetectHumanHandPoseRequest = { let r = VNDetectHumanHandPoseRequest(); r.maximumHandCount = 2; return r }()
    private let context = CIContextHolder()
    private let gridContext = CIContext()
    private let cpu = CPUMeter()
    private var rate = AnalysisRate()
    private var preview = false, lastPreviewAt = 0.0, seq = 0, ended = false
    private var observers: [NSObjectProtocol] = []
    // desk memory (all touched on `queue` only)
    private var desk: DeskMemory?
    private var corners: [DeskPoint] = []
    private var lastWrists: [DeskPoint] = []
    private var calmImage: CGImage?, calmAt = 0.0
    private var lastStep = DeskStep()
    private var wantStill: [(CGImage?) -> Void] = []
    private var pointed = 100000
    private var looked = 0
    /// Until this time (ms) the analysis holds at the resting rate: TAI's model is reading a picture and needs the chip.
    private var yieldUntil = 0.0
    private var clipFrames: [Data] = [], clipUntil = 0.0, clipDone: (([String: Any]) -> Void)?
    private var lastLabels: [UInt8] = [], lastLabelsWidth = 0, lastLabelsHeight = 0
    // capture from the hand (v6.8.8 D1R): the tracker of what a hand holds, the ids its views are kept under
    // (200001 on) and the ids captures are known by (DESK_HELD_ID_MIN + 1 on). Nil: no capture is on.
    private var held: DeskHeld?
    /// v6.8.8 D2: the most recent analysed frame in which no hand was detected (at most once every DESK_EMPTY_GAP_MS),
    /// with or without a marked work area. No desk event, relearn or new work area clears it; it goes with the run. It
    /// never leaves memory: only deskFindSide reads it.
    private var emptyImage: CGImage?, emptyAt = -Double.infinity
    private var sideId = 200000
    private var heldId = DESK_HELD_ID_MIN
    /// v6.8.8 D0: the Desk Lab's measuring switch (`desk.measure` on the track call; set before the run starts, read on
    /// `queue`). On: each try is also measured four ways after its own message (`deskSideMeasure`). Off: nothing changes.
    var measureSides = false
    var onFrame: (([String: Any]) -> Void)?
    var onEnd: ((String) -> Void)?
    let deviceId: String

    init(deviceId: String) { self.deviceId = deviceId }

    func start(device: AVCaptureDevice, fps: Double, preview: Bool, corners: [DeskPoint]?) throws {
        let input = try AVCaptureDeviceInput(device: device)
        guard session.canAddInput(input) else { throw ImageSourceError.unavailable("The camera could not be opened.") }
        session.addInput(input)
        output.alwaysDiscardsLateVideoFrames = true
        output.setSampleBufferDelegate(self, queue: queue)
        guard session.canAddOutput(output) else { throw ImageSourceError.unavailable("The camera gave no video output.") }
        session.addOutput(output)
        rate = AnalysisRate(maxFps: fps); self.preview = preview && !sensesExchangeDir.isEmpty
        self.corners = corners ?? []
        // The chosen camera going away ends the run; another camera is never used instead.
        observers.append(NotificationCenter.default.addObserver(forName: AVCaptureDevice.wasDisconnectedNotification, object: device, queue: .main) { [weak self] _ in self?.end("camera-gone") })
        observers.append(DistributedNotificationCenter.default().addObserver(forName: NSNotification.Name("com.apple.screenIsLocked"), object: nil, queue: .main) { [weak self] _ in self?.end("screen-locked") })
        _ = cpu.sample()
        queue.async { self.session.startRunning() }
    }

    func end(_ reason: String) {
        guard !ended else { return }
        ended = true
        for o in observers { NotificationCenter.default.removeObserver(o); DistributedNotificationCenter.default().removeObserver(o) }
        observers = []
        queue.async {
            self.session.stopRunning(); self.removePreview()   // the camera indicator turns off; the preview goes
            // desk memory, the object pictures and an unfinished clip are forgotten with the run
            self.desk = nil; self.calmImage = nil; self.held = nil; self.clipFrames = []; self.clipDone?(["recorded": false]); self.clipDone = nil
            self.wantStill.forEach { $0(nil) }; self.wantStill = []
            DeskPictures.shared.clear()
        }
        DispatchQueue.main.async { self.onEnd?(reason) }
    }

    // ── what the page can ask of the running track (HandPoseModule `desk`) ──
    /// Mark the work area (again). Nil turns desk memory off. Answers on the main queue.
    func setCorners(_ c: [DeskPoint]?, _ done: @escaping ([String: Any]) -> Void) {
        queue.async {
            self.corners = c ?? []; self.desk = nil; self.calmImage = nil; self.lastStep = DeskStep()
            self.clipFrames = []; self.clipDone?(["recorded": false]); self.clipDone = nil   // a clip of the old work area ends here
            DispatchQueue.main.async { done(["corners": self.corners.count == 4]) }
        }
    }
    func relearn(_ done: @escaping ([String: Any]) -> Void) {
        queue.async { self.desk?.relearn(); self.calmImage = nil; DispatchQueue.main.async { done(["relearning": self.desk != nil]) } }
    }
    /// What is at (x, y) of the frame (0–1), where Ty points? Looked for in the last picture of the calm desk (no hand
    /// in it), or, with none yet, in the next frame, where an instance under his wrist is refused as his hand.
    func point(x: Double, y: Double, avoid: DeskPoint?, _ done: @escaping ([String: Any]) -> Void) {
        queue.async {
            guard !self.ended else { DispatchQueue.main.async { done(["found": false, "reason": "stopped"]) }; return }
            self.pointed += 1
            let id = self.pointed, area = self.desk.map { Double($0.maskCells) / Double(max(1, $0.cols * $0.rows)) } ?? 1
            let look: (CGImage?, Bool) -> Void = { image, calm in
                guard let image = image else { DispatchQueue.main.async { done(["found": false, "reason": "vision-failed"]) }; return }
                self.visionQueue.async {
                    let W = Double(image.width), H = Double(image.height), side = W * DESK_POINT_CROP_SHARE
                    let crop = CGRect(x: x * W - side / 2, y: y * H - side / 2, width: side, height: side)
                    let found = deskFindObject(in: image, crop: crop, ask: .point(DeskPoint(x: x * W, y: y * H), avoid: calm ? nil : avoid.map { DeskPoint(x: $0.x * W, y: $0.y * H) }), workAreaPixels: area * W * H)
                    var info = deskObjectInfo(id: id, found: found, imageWidth: image.width, imageHeight: image.height, frame: image)
                    info["calm"] = calm
                    let answer = info
                    self.queue.async { self.lastLabels = found.labels; self.lastLabelsWidth = found.labelsWidth; self.lastLabelsHeight = found.labelsHeight }
                    DispatchQueue.main.async { done(answer) }
                }
            }
            if let calm = self.calmImage { look(calm, true) } else { self.wantStill.append { look($0, false) } }
        }
    }
    /// D11: the work area as TAI sees it, from the next frame: cropped to the area, each tag's number drawn beside its
    /// object (DeskLook.swift). Held with the run's object pictures under the id returned; ObjectLiftModule hands it out
    /// like one of them, and it is forgotten when the run ends.
    func look(tags: [(n: Int, x: Double, y: Double)], _ done: @escaping ([String: Any]) -> Void) {
        queue.async {
            guard !self.ended else { DispatchQueue.main.async { done(["found": false, "reason": "stopped"]) }; return }
            self.looked += 1
            let id = 800000 + self.looked, corners = self.corners
            self.wantStill.append { image in
                guard let image = image else { DispatchQueue.main.async { done(["found": false, "reason": "vision-failed"]) }; return }
                self.visionQueue.async {
                    guard let p = deskLookPicture(image, corners: corners, tags: tags) else { DispatchQueue.main.async { done(["found": false, "reason": "vision-failed"]) }; return }
                    DeskPictures.shared.put(id, DeskPictures.Picture(png: p.data, width: p.width, height: p.height, box: p.box, stillWidth: image.width, stillHeight: image.height))
                    let answer: [String: Any] = ["found": true, "picture": id, "width": p.width, "height": p.height, "bytes": p.data.count, "objects": tags.count]
                    DispatchQueue.main.async { done(answer) }
                }
            }
        }
    }
    /// D11: while TAI's on-device model reads a desk picture, hand analysis holds at 15 a second instead of 30, so the two
    /// don't fight over the chip (Ty's desk-2 run: answers took very long). It lifts by itself after 45 s at most.
    /// v6.8.8 D1R, a capture from the hand. On with `fromHand`: a new tracker with its own id (`object`), whatever desk
    /// memory is doing. Anything else ends the capture that is on. `hands`: hands in view at that moment.
    func capture(_ on: Bool, fromHand: Bool, _ done: @escaping ([String: Any]) -> Void) {
        queue.async {
            self.held?.stop()
            if on && fromHand { self.heldId += 1; self.held = DeskHeld(object: self.heldId, tMs: Date().timeIntervalSince1970 * 1000) }
            else { self.held = nil }
            let capturing = self.held != nil, object = self.held?.object ?? 0, hands = self.lastWrists.count
            DispatchQueue.main.async { done(["capturing": capturing, "object": object, "hands": hands]) }
        }
    }
    func yield(_ on: Bool, _ done: @escaping ([String: Any]) -> Void) {
        queue.async {
            self.yieldUntil = on ? Date().timeIntervalSince1970 * 1000 + 45000 : 0
            DispatchQueue.main.async { done(["yielding": on]) }
        }
    }
    /// What desk memory sees now: the grids at analysis size and its numbers (never a camera picture).
    func snapshot(_ done: @escaping ([String: Any]) -> Void) {
        queue.async {
            var out: [String: Any] = ["desk": self.desk != nil, "state": self.lastStep.state, "noise": deskRound4(self.lastStep.noise), "changed": deskRound4(self.lastStep.changedShare),
                                      "corners": self.corners.map { [deskRound4($0.x), deskRound4($0.y)] }]
            if let d = self.desk {
                out["w"] = d.w; out["h"] = d.h; out["cols"] = d.cols; out["rows"] = d.rows; out["maskCells"] = d.maskCells; out["frames"] = d.frames
                out["brightness"] = Data(d.brightness()).base64EncodedString()
                out["cells"] = Data(d.cellStates(tMs: Date().timeIntervalSince1970 * 1000)).base64EncodedString()
            }
            if !self.lastLabels.isEmpty { out["labels"] = Data(self.lastLabels).base64EncodedString(); out["labelsWidth"] = self.lastLabelsWidth; out["labelsHeight"] = self.lastLabelsHeight }
            DispatchQueue.main.async { done(out) }
        }
    }
    /// Record `seconds` of brightness grids and joints, then write them as one clip file in the exchange directory.
    func recordClip(seconds: Double, _ done: @escaping ([String: Any]) -> Void) {
        queue.async {
            guard self.desk != nil, self.clipDone == nil, !sensesExchangeDir.isEmpty else { DispatchQueue.main.async { done(["recorded": false]) }; return }
            self.clipFrames = []; self.clipUntil = Date().timeIntervalSince1970 * 1000 + max(1, min(DESK_CLIP_MAX_SECONDS, seconds)) * 1000
            self.clipDone = { r in DispatchQueue.main.async { done(r) } }
        }
    }
    private func finishClip() {
        guard let done = clipDone, let d = desk else { return }
        clipDone = nil
        var data = deskClipHeader(width: d.w, height: d.h, corners: corners, count: clipFrames.count)
        for f in clipFrames { data.append(f) }
        let frames = clipFrames.count
        clipFrames = []
        let path = URL(fileURLWithPath: sensesExchangeDir).appendingPathComponent(DESK_CLIP_FILE).path
        let ok = FileManager.default.createFile(atPath: path, contents: data, attributes: [.posixPermissions: 0o600])
        done(["recorded": ok, "file": DESK_CLIP_FILE, "frames": frames, "bytes": data.count])
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard !ended else { return }
        let now = Date().timeIntervalSince1970 * 1000
        guard let buffer = CMSampleBufferGetImageBuffer(sample) else { return }
        if preview && now - lastPreviewAt >= DESK_PREVIEW_GAP_MS { lastPreviewAt = now; writePreview(buffer) }
        if !wantStill.isEmpty { let image = context.cgImage(buffer), asked = wantStill; wantStill = []; asked.forEach { $0(image) } }
        guard rate.admit(now) else { return }   // dropped by timestamp before any analysis
        let captured = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
        let hostNow = CMTimeGetSeconds(CMClockGetTime(CMClockGetHostTimeClock()))
        let t0 = Date().timeIntervalSince1970 * 1000
        var hands: [[String: Any]] = [], jointsOnly: [[String: [Double]]] = [], wrists: [DeskPoint] = [], analysed = false
        do {
            try VNImageRequestHandler(cvPixelBuffer: buffer, orientation: .up, options: [:]).perform([request])
            analysed = true
            for obs in request.results ?? [] {
                var joints: [String: [Double]] = [:]
                for (j, name) in HAND_JOINTS {
                    if let p = try? obs.recognizedPoint(j) { joints[name] = [round4(Double(p.location.x)), round4(1 - Double(p.location.y)), round4(Double(p.confidence))] }
                }
                let chirality = obs.chirality == .left ? "left" : obs.chirality == .right ? "right" : "unknown"
                hands.append(["chirality": chirality, "confidence": round4(Double(obs.confidence)), "joints": joints])
                jointsOnly.append(joints)
                if let w = joints["wrist"] { wrists.append(DeskPoint(x: w[0], y: w[1])) }
            }
        } catch { /* a failed analysis is a frame with no hands */ }
        let analyzeMs = Date().timeIntervalSince1970 * 1000 - t0
        // v6.8.8 D2: no hand detected in a frame that was analysed: the scene with no hand in it (a failed analysis is not that)
        if analysed && (request.results ?? []).isEmpty && now - emptyAt >= DESK_EMPTY_GAP_MS, let image = context.cgImage(buffer) { emptyImage = image; emptyAt = now }
        // Is a hand moving? (its wrist against the nearest wrist of the frame before; position only, never size)
        var moving = wrists.count != lastWrists.count
        for w in wrists { if let d = lastWrists.map({ hypot($0.x - w.x, $0.y - w.y) }).min(), d > 0.006 { moving = true } }
        lastWrists = wrists
        let fps = rate.observe(hands: hands.count, nowMs: now, moving: moving, cool: ProcessInfo.processInfo.thermalState == .nominal && now >= yieldUntil)
        let w = CVPixelBufferGetWidth(buffer), h = CVPixelBufferGetHeight(buffer)
        seq += 1
        var frame: [String: Any] = ["seq": seq, "w": w, "h": h, "sourceWidth": w, "sourceHeight": h, "hands": hands, "analyzeMs": round1(analyzeMs),
                                    "rateFps": fps, "moving": moving, "preview": preview]
        if corners.count == 4, w > 0, h > 0 {
            let t1 = Date().timeIntervalSince1970 * 1000
            frame["desk"] = deskFrame(buffer, width: w, height: h, now: now, joints: jointsOnly, handsJSON: hands)
            frame["deskMs"] = round1(Date().timeIntervalSince1970 * 1000 - t1)
        }
        // v6.8.8 D1R: a capture from the hand runs with or without a marked work area
        if w > 0, h > 0, let info = heldFrame(buffer, width: w, height: h, now: now, joints: jointsOnly) { frame["held"] = info }
        let spent = Date().timeIntervalSince1970 * 1000 - t0
        frame["captureToSendMs"] = round1(max(0, (hostNow - captured) * 1000) + spent)
        frame["cpuPercent"] = round1(cpu.sample()); frame["sentAt"] = Date().timeIntervalSince1970 * 1000
        let message = frame
        DispatchQueue.main.async { if !self.ended { self.onFrame?(message) } }
    }
    /// One analysed frame through desk memory: its status and events for the page; each event's part of the picture
    /// then goes to Vision on another queue (a `deskObject` message follows).
    private func deskFrame(_ buffer: CVPixelBuffer, width W: Int, height H: Int, now: Double, joints: [[String: [Double]]], handsJSON: [[String: Any]]) -> [String: Any] {
        let gw = DESK_W, gh = max(DESK_CELL * 4, (DESK_W * H / W) / DESK_CELL * DESK_CELL)
        if desk == nil || desk!.h != gh { desk = DeskMemory(width: gw, height: gh, corners: corners); calmImage = nil }
        guard let d = desk, d.usable, let luma = deskBrightness(buffer, width: gw, height: gh, context: gridContext) else { return ["state": "no-area", "noise": 0, "changed": 0, "recalibrate": false, "relearned": false, "events": [[String: Any]]()] }
        let r = d.step(luma, tMs: now, zones: deskHandZones(joints, width: gw, height: gh))
        lastStep = r
        if clipDone != nil {
            if now <= clipUntil { clipFrames.append(deskClipFrame(t: now, handsJSON: (try? JSONSerialization.data(withJSONObject: handsJSON)) ?? Data("[]".utf8), luma: luma)) }
            else { finishClip() }
        }
        var events: [[String: Any]] = []
        if !r.events.isEmpty {
            // Something set down is pictured as it lies now; something taken away, from the last picture of the calm desk.
            let live = context.cgImage(buffer), before = calmImage
            let area = Double(d.maskCells) / Double(max(1, d.cols * d.rows))
            for e in r.events {
                events.append(deskEventInfo(e, gridWidth: gw, gridHeight: gh))
                guard let image = e.kind == "removed" ? (before ?? live) : live else { continue }
                let fx = Double(image.width) / Double(gw), fy = Double(image.height) / Double(gh)
                let hull = e.hull.map { DeskPoint(x: ($0.x + 0.5) * fx, y: ($0.y + 0.5) * fy) }
                let bw = Double(e.x1 - e.x0) * fx, bh = Double(e.y1 - e.y0) * fy, pad = max(bw, bh) * DESK_REGION_PAD + 12
                let crop = CGRect(x: Double(e.x0) * fx - pad, y: Double(e.y0) * fy - pad, width: bw + pad * 2, height: bh + pad * 2)
                let id = e.id
                visionQueue.async {
                    let found = deskFindObject(in: image, crop: crop, ask: .region(hull), workAreaPixels: area * Double(image.width * image.height))
                    let info = deskObjectInfo(id: id, found: found, imageWidth: image.width, imageHeight: image.height, frame: image)
                    self.queue.async { self.lastLabels = found.labels; self.lastLabelsWidth = found.labelsWidth; self.lastLabelsHeight = found.labelsHeight }
                    DispatchQueue.main.async { if !self.ended { self.onFrame?(["deskObject": info]) } }
                }
            }
            calmImage = nil
        }
        // The calm desk, pictured at most once a second: no hand in view and nothing differing from the reference.
        if r.state == "watching" && joints.isEmpty && r.events.isEmpty && r.changedShare < 0.002 && now - calmAt >= 1000 { calmImage = context.cgImage(buffer); calmAt = now }
        if r.relearned { calmImage = nil }
        return deskStatusInfo(r, events: events)
    }
    /// Capture from the hand (v6.8.8 D1R): one analysed frame for the tracker. When it says so, a view is tried of the
    /// followed hand, or, with none followed, of every hand in view. Returns what the page shows: the capture's id,
    /// whether a hand is followed, how often it was lost, the views kept. Nil: no capture is on.
    private func heldFrame(_ buffer: CVPixelBuffer, width W: Int, height H: Int, now: Double, joints: [[String: [Double]]]) -> [String: Any]? {
        guard let s = held else { return nil }
        let gw = DESK_W, gh = max(DESK_CELL * 4, (DESK_W * H / W) / DESK_CELL * DESK_CELL)
        if s.feed(joints, width: gw, height: gh, tMs: now), !s.hands.isEmpty, let image = context.cgImage(buffer) {
            s.tried(tMs: now)
            takeSide(object: s.object, hands: s.hands, last: s.lastSign, lastAspect: s.lastAspect, image: image, empty: emptyImage, joints: joints, gridWidth: gw, gridHeight: gh)
        }
        return ["object": s.object, "following": s.following, "lost": s.lost, "views": s.views]
    }
    /// One try at a view of what a hand holds: Vision on the part of the picture around each hand in `hands` (another
    /// queue); the hand that holds something is the try (deskHeldPick), then a `deskSide` message. Found or not, the
    /// tracker hears back on `queue`. Sized in palm lengths of that hand: nothing remembered from the desk is used.
    /// `empty` (v6.8.8 D2): the last picture with no hand in it, or nil; the cut keeps only what is new at the hand.
    private func takeSide(object: Int, hands: [DeskPalm], last: [UInt8], lastAspect: Double, image: CGImage, empty: CGImage?, joints: [[String: [Double]]], gridWidth gw: Int, gridHeight gh: Int) {
        sideId += 1
        let id = sideId
        let fx = Double(image.width) / Double(gw), fy = Double(image.height) / Double(gh)
        let zones = deskHandZones(joints, width: image.width, height: image.height)
        let W = image.width, H = image.height
        let measure = measureSides, handsInView = joints.count
        visionQueue.async {
            var all: [DeskSideFound] = [], crops: [CGRect] = []
            for hand in hands {
                let grow = hand.palm * DESK_SIDES_CROP_PALMS
                let crop = CGRect(x: (hand.x0 - grow) * fx, y: (hand.y0 - grow) * fy, width: (hand.x1 - hand.x0 + grow * 2) * fx, height: (hand.y1 - hand.y0 + grow * 2) * fy)
                crops.append(crop)
                all.append(deskFindSide(in: image, crop: crop, zones: zones, restArea: 0, gridPerPixel: 2 / (fx + fy), palm: hand.palm, last: last, lastAspect: lastAspect, empty: empty))
            }
            let pick = deskHeldPick(held: all.map { $0.held }, palms: hands.map { $0.palm })
            guard pick >= 0 else {
                self.queue.async { if let s = self.held, s.object == object { s.done(added: false, held: false) } }
                return
            }
            let seen = all[pick], crop = crops[pick], hand = hands[pick]
            let png = seen.picture.flatMap { deskPNG($0) }
            // why nothing was added (a picture that could not be made small enough is "no-picture")
            let reason = png != nil ? "" : seen.reason.isEmpty ? "no-picture" : seen.reason
            if let png = png, !self.ended {   // a view finished after Stop is not kept
                let box: [String: Double] = ["x": deskRound4(Double(crop.minX) / Double(W)), "y": deskRound4(Double(crop.minY) / Double(H)), "w": deskRound4(Double(crop.width) / Double(W)), "h": deskRound4(Double(crop.height) / Double(H))]
                DeskPictures.shared.put(id, DeskPictures.Picture(png: png.data, width: png.width, height: png.height, box: box, stillWidth: W, stillHeight: H))
            }
            let found = png != nil, width = png?.width ?? 0, height = png?.height ?? 0, bytes = png?.data.count ?? 0
            self.queue.async {
                guard !self.ended else { return }
                var n = 0, following = false
                if let s = self.held, s.object == object { s.done(added: found, held: seen.held, x: hand.x, y: hand.y, sign: seen.sign, aspect: seen.aspect); n = s.views; following = s.following }
                let why: [String: Any] = found ? [:] : ["reason": reason, "ratio": -1.0] as [String: Any]
                let info: [String: Any] = (["object": object, "side": id, "n": n, "found": found, "held": seen.held, "following": following, "hands": handsInView, "width": width, "height": height, "bytes": bytes,
                                            "sharp": seen.sharp, "handShare": seen.handShare, "difference": seen.difference, "palms": seen.palms, "behind": seen.behind,
                                            "newPicture": seen.newPicture, "newTrusted": seen.newTrusted, "newGuard": seen.newGuard, "newShares": seen.newShares, "newRefused": seen.newRefused, "newFallback": seen.newFallback] as [String: Any]).merging(why) { a, _ in a }
                DispatchQueue.main.async { if !self.ended { self.onFrame?(["deskSide": info] as [String: Any]) } }
            }
            // v6.8.8 D0, the measuring switch: the same try measured, after its own message (numbers and reason codes
            // only; DeskVision.swift deskMeasureSide). A capture from the hand has no size at rest, so `restArea` is 0:
            // `cropCaps` (the old cut, which needs it) means nothing here, `restPalm2` and `lift` read -1.
            if measure {
                var m = deskMeasureSide(in: image, crop: crop, zones: zones, restArea: 0, gridPerPixel: 2 / (fx + fy), lift: 0, palm: hand.palm)
                m["object"] = object; m["side"] = id; m["found"] = found; m["reason"] = reason; m["hands"] = handsInView
                m["restPalm2"] = -1.0
                DispatchQueue.main.async { if !self.ended { self.onFrame?(["deskSideMeasure": m] as [String: Any]) } }
            }
        }
    }
    /// Overwrites the one preview file (temp file, then rename, so the launcher never reads half a picture).
    private func writePreview(_ buffer: CVPixelBuffer) {
        guard !ended, let image = context.cgImage(buffer), let jpeg = encodeLookJPEG(image, maxSide: DESK_PREVIEW_MAX_SIDE, quality: DESK_PREVIEW_QUALITY) else { return }
        let dir = URL(fileURLWithPath: sensesExchangeDir)
        let temp = dir.appendingPathComponent(DESK_PREVIEW_TEMP).path, target = dir.appendingPathComponent(DESK_PREVIEW_FILE).path
        guard FileManager.default.createFile(atPath: temp, contents: jpeg.data, attributes: [.posixPermissions: 0o600]) else { return }
        if rename(temp, target) != 0 { try? FileManager.default.removeItem(atPath: temp) }
    }
    private func removePreview() {
        guard !sensesExchangeDir.isEmpty else { return }
        let dir = URL(fileURLWithPath: sensesExchangeDir)
        for name in [DESK_PREVIEW_FILE, DESK_PREVIEW_TEMP] { try? FileManager.default.removeItem(atPath: dir.appendingPathComponent(name).path) }
    }
    private func round4(_ x: Double) -> Double { (x * 10000).rounded() / 10000 }
    private func round1(_ x: Double) -> Double { (x * 10).rounded() / 10 }
}

/// A saved clip played through desk memory as if it were the camera: the same messages, at the clip's own pace.
final class DeskReplay: @unchecked Sendable {
    private let clip: DeskClip
    private let queue = DispatchQueue(label: "locai.senses.deskreplay")
    private var stopped = false
    var onFrame: (([String: Any]) -> Void)?
    var onEnd: ((Int) -> Void)?
    init(clip: DeskClip) { self.clip = clip }
    func stop() { stopped = true }   // read between frames by the loop below
    func start() {
        queue.async {
            let d = DeskMemory(width: self.clip.w, height: self.clip.h, corners: self.clip.corners)
            let began = Date().timeIntervalSince1970 * 1000, first = self.clip.frames.first?.t ?? 0
            var sent = 0
            for (i, f) in self.clip.frames.enumerated() {
                if self.stopped { break }
                let wait = (f.t - first) - (Date().timeIntervalSince1970 * 1000 - began)
                if wait > 1 { Thread.sleep(forTimeInterval: min(1, wait / 1000)) }
                let r = d.step(f.luma, tMs: f.t, zones: deskHandZones(f.hands, width: self.clip.w, height: self.clip.h))
                let hands = ((try? JSONSerialization.jsonObject(with: f.handsJSON)) as? [[String: Any]]) ?? []
                let frame: [String: Any] = ["seq": i + 1, "w": self.clip.w, "h": self.clip.h, "sourceWidth": self.clip.w, "sourceHeight": self.clip.h, "hands": hands, "analyzeMs": 0,
                                            "captureToSendMs": 0, "cpuPercent": 0, "rateFps": 15, "moving": false, "preview": false, "replay": true, "sentAt": Date().timeIntervalSince1970 * 1000,
                                            "desk": deskStatusInfo(r, events: r.events.map { deskEventInfo($0, gridWidth: self.clip.w, gridHeight: self.clip.h) })]
                sent += 1
                DispatchQueue.main.async { self.onFrame?(frame) }
            }
            let total = sent
            DispatchQueue.main.async { self.onEnd?(total) }
        }
    }
}

final class HandPoseModule: BrokerModule {
    let id = "handPose"
    let version = "2"
    private var running: HandTracker?
    private var replaying: DeskReplay?

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["track", "desk", "replay"], "readiness": cameraDevices().isEmpty ? "not-applicable" : "ready",
         "readinessReason": cameraDevices().isEmpty ? "No camera is connected." : "", "permission": ["camera": cameraPermission()],
         "osGating": ["minimum": "26.0"], "writes": "none", "joints": HAND_JOINTS.count, "maxHands": 2, "deskMemory": true, "measureSides": true]
    }

    func shutdown() { running?.end("shutdown"); replaying?.stop() }

    func invoke(_ call: BrokerCall) {
        guard call.op == "track" || call.op == "desk" || call.op == "replay" else { call.fail("unsupported", "handPose has no operation \(call.op).", .invalid); return }
        guard (call.args["purpose"] as? String) == DESK_LAB_PURPOSE else { call.fail("consent", "Hand tracking runs only from the Desk Lab's Start button.", .refused); return }
        if call.op == "desk" { deskOp(call); return }
        guard running == nil, replaying == nil else { call.fail("busy", "The Desk Lab is already tracking. Stop it first.", .refused); return }
        if call.op == "replay" { replay(call); return }
        guard let deviceId = call.args["deviceId"] as? String, !deviceId.isEmpty else { call.fail("invalid", "Choose a camera first.", .invalid); return }
        guard let device = cameraDevices().first(where: { $0.uniqueID == deviceId }) else {
            call.fail("camera-gone", "The camera you chose isn't connected, so the Desk Lab didn't switch to another one.", .unavailable); return
        }
        let fps = (call.args["fps"] as? Double) ?? Double((call.args["fps"] as? Int) ?? 10)
        let preview = (call.args["preview"] as? Bool) ?? false   // default: joints only
        let corners = deskCorners((call.args["desk"] as? [String: Any])?["corners"])
        let measureSides = ((call.args["desk"] as? [String: Any])?["measure"] as? Bool) == true   // v6.8.8 D0; off unless asked
        Task { @MainActor in
            if cameraPermission() == "not-requested" { _ = await AVCaptureDevice.requestAccess(for: .video) }
            guard cameraPermission() == "granted" else { call.fail("permission", "Camera permission is off for LocAI Senses.", .denied); return }
            let tracker = HandTracker(deviceId: deviceId)
            tracker.measureSides = measureSides
            var frames = 0
            tracker.onFrame = { frame in frames += 1; call.chunk(frame) }
            tracker.onEnd = { [weak self] reason in
                self?.running = nil
                if reason == "camera-gone" { call.fail("camera-gone", "The camera you chose disconnected, so tracking stopped. The Desk Lab didn't switch to another camera.", .unavailable) }
                else { call.finish(["stopped": reason, "frames": frames], receiptExtra: ["count": frames]) }
            }
            call.onCancel = { tracker.end("stopped") }
            do { try tracker.start(device: device, fps: fps, preview: preview, corners: corners); self.running = tracker }
            catch { call.fail("camera", "\(error)", .unavailable) }
        }
    }

    /// Something asked of the running track. Each answers once.
    private func deskOp(_ call: BrokerCall) {
        guard let tracker = running else { call.fail("desk-lab-off", "The Desk Lab isn't running.", .refused); return }
        let what = (call.args["do"] as? String) ?? ""
        let answer: ([String: Any]) -> Void = { result in call.finish(result) }
        switch what {
        case "corners":
            if call.args["corners"] is NSNull || call.args["corners"] == nil { tracker.setCorners(nil, answer) }
            else if let c = deskCorners(call.args["corners"]) { tracker.setCorners(c, answer) }
            else { call.fail("invalid", "The work area needs four corners.", .invalid) }
        case "relearn": tracker.relearn(answer)
        case "point":
            guard let x = (call.args["x"] as? NSNumber)?.doubleValue, let y = (call.args["y"] as? NSNumber)?.doubleValue, x >= 0, x <= 1, y >= 0, y <= 1 else { call.fail("invalid", "Point at a place in the picture.", .invalid); return }
            let avoid = (call.args["avoid"] as? [NSNumber]).flatMap { $0.count >= 2 ? DeskPoint(x: $0[0].doubleValue, y: $0[1].doubleValue) : nil }
            tracker.point(x: x, y: y, avoid: avoid, answer)
        case "look":
            let raw = (call.args["tags"] as? [[NSNumber]]) ?? []
            let tags = raw.filter { $0.count >= 3 }.prefix(12).map { (n: $0[0].intValue, x: $0[1].doubleValue, y: $0[2].doubleValue) }
            tracker.look(tags: Array(tags), answer)
        case "yield": tracker.yield((call.args["on"] as? Bool) ?? false, answer)
        case "capture": tracker.capture((call.args["on"] as? Bool) ?? false, fromHand: (call.args["from"] as? String) == "hand", answer)
        case "snapshot": tracker.snapshot(answer)
        case "clip": tracker.recordClip(seconds: (call.args["seconds"] as? NSNumber)?.doubleValue ?? 10, answer)
        default: call.fail("unsupported", "The Desk Lab has no action \(what).", .invalid)
        }
    }

    private func replay(_ call: BrokerCall) {
        let name = (call.args["file"] as? String) ?? DESK_CLIP_FILE
        guard !sensesExchangeDir.isEmpty, !name.contains("/"), !name.contains(".."),
              let data = FileManager.default.contents(atPath: URL(fileURLWithPath: sensesExchangeDir).appendingPathComponent(name).path), let clip = deskDecodeClip(data), !clip.frames.isEmpty else {
            call.fail("invalid", "That clip can't be read.", .invalid); return
        }
        let r = DeskReplay(clip: clip)
        r.onFrame = { frame in call.chunk(frame) }
        r.onEnd = { [weak self] frames in self?.replaying = nil; call.finish(["stopped": "replay-ended", "frames": frames], receiptExtra: ["count": frames]) }
        call.onCancel = { r.stop() }
        replaying = r
        r.start()
    }
}
