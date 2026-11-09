// LocAI v6.8.6.6 Gate 6 — module "handPose" in LocAI Senses.app: the Desk Lab's hand tracking (Test Lab). Ty's workbench
// for Apple Vision's hand-pose detection, ahead of a projected desk workspace. It is NOT TAI watching: only the owner's
// Start click (a per-use `desk-lab` grant, purpose set by the launcher) opens a run, and TAI has no route to it.
//   track  {deviceId, fps ≤ 15, width ≤ 640, purpose}: runs VNDetectHumanHandPoseRequest (up to 2 hands, 21 joints each)
//          on live frames from the chosen camera and streams, per analyzed frame, THAT frame (downscaled JPEG, no crop or
//          rotation, so the page draws exactly what Vision saw) with the joints (normalized, top-left origin), confidences,
//          analysis time, capture-to-send delay and this process's CPU use. Ends on cancel (Stop / leaving the page /
//          hidden tab), when the screen locks, when the camera disconnects (never switching to another one), or at the
//          call's deadline. Nothing is saved; frames live only in memory until sent.
// VERIFY on the owner's Mac (macOS 26): Desk View and the built-in camera both stream; the camera indicator turns off on
// every end; `com.apple.screenIsLocked` ends the run.
import AVFoundation
import AppKit
import Foundation
import Vision

let DESK_LAB_PURPOSE = "desk-lab"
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

final class HandTracker: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let session = AVCaptureSession()
    private let output = AVCaptureVideoDataOutput()
    private let queue = DispatchQueue(label: "locai.senses.handpose")
    private let request: VNDetectHumanHandPoseRequest = { let r = VNDetectHumanHandPoseRequest(); r.maximumHandCount = 2; return r }()
    private let context = CIContextHolder()
    private let cpu = CPUMeter()
    private var minGapMs = 66.0, lastAt = 0.0, width = 480, seq = 0, ended = false
    private var observers: [NSObjectProtocol] = []
    var onFrame: (([String: Any]) -> Void)?
    var onEnd: ((String) -> Void)?
    let deviceId: String

    init(deviceId: String) { self.deviceId = deviceId }

    func start(device: AVCaptureDevice, fps: Double, width: Int) throws {
        let input = try AVCaptureDeviceInput(device: device)
        guard session.canAddInput(input) else { throw ImageSourceError.unavailable("The camera could not be opened.") }
        session.addInput(input)
        output.alwaysDiscardsLateVideoFrames = true
        output.setSampleBufferDelegate(self, queue: queue)
        guard session.canAddOutput(output) else { throw ImageSourceError.unavailable("The camera gave no video output.") }
        session.addOutput(output)
        minGapMs = 1000 / max(1, min(fps, 15)); self.width = max(160, min(width, 640))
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
        queue.async { self.session.stopRunning() }   // the camera indicator turns off
        DispatchQueue.main.async { self.onEnd?(reason) }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard !ended else { return }
        let now = Date().timeIntervalSince1970 * 1000
        guard now - lastAt >= minGapMs, let buffer = CMSampleBufferGetImageBuffer(sample) else { return }
        lastAt = now
        let captured = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
        let hostNow = CMTimeGetSeconds(CMClockGetTime(CMClockGetHostTimeClock()))
        let t0 = Date().timeIntervalSince1970 * 1000
        var hands: [[String: Any]] = []
        do {
            try VNImageRequestHandler(cvPixelBuffer: buffer, orientation: .up, options: [:]).perform([request])
            for obs in request.results ?? [] {
                var joints: [String: [Double]] = [:]
                for (j, name) in HAND_JOINTS {
                    if let p = try? obs.recognizedPoint(j) { joints[name] = [round4(Double(p.location.x)), round4(1 - Double(p.location.y)), round4(Double(p.confidence))] }
                }
                let chirality = obs.chirality == .left ? "left" : obs.chirality == .right ? "right" : "unknown"
                hands.append(["chirality": chirality, "confidence": round4(Double(obs.confidence)), "joints": joints])
            }
        } catch { /* a failed analysis is a frame with no hands */ }
        let analyzeMs = Date().timeIntervalSince1970 * 1000 - t0
        // The exact buffer Vision analyzed, downscaled for display only.
        guard let image = context.cgImage(buffer), let jpeg = encodeLookJPEG(image, maxSide: width, quality: 0.6) else { return }
        seq += 1
        let frame: [String: Any] = ["seq": seq, "frame": jpeg.data.base64EncodedString(), "w": jpeg.width, "h": jpeg.height,
                                    "sourceWidth": image.width, "sourceHeight": image.height, "hands": hands, "analyzeMs": round1(analyzeMs),
                                    "captureToSendMs": round1(max(0, (hostNow - captured) * 1000) + analyzeMs), "cpuPercent": round1(cpu.sample()), "sentAt": Date().timeIntervalSince1970 * 1000]
        DispatchQueue.main.async { if !self.ended { self.onFrame?(frame) } }
    }
    private func round4(_ x: Double) -> Double { (x * 10000).rounded() / 10000 }
    private func round1(_ x: Double) -> Double { (x * 10).rounded() / 10 }
}

final class HandPoseModule: BrokerModule {
    let id = "handPose"
    let version = "1"
    private var running: HandTracker?

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["track"], "readiness": cameraDevices().isEmpty ? "not-applicable" : "ready",
         "readinessReason": cameraDevices().isEmpty ? "No camera is connected." : "", "permission": ["camera": cameraPermission()],
         "osGating": ["minimum": "26.0"], "writes": "none", "joints": HAND_JOINTS.count, "maxHands": 2]
    }

    func shutdown() { running?.end("shutdown") }

    func invoke(_ call: BrokerCall) {
        guard call.op == "track" else { call.fail("unsupported", "handPose has no operation \(call.op).", .invalid); return }
        guard (call.args["purpose"] as? String) == DESK_LAB_PURPOSE else { call.fail("consent", "Hand tracking runs only from the Desk Lab's Start button.", .refused); return }
        guard running == nil else { call.fail("busy", "The Desk Lab is already tracking. Stop it first.", .refused); return }
        guard let deviceId = call.args["deviceId"] as? String, !deviceId.isEmpty else { call.fail("invalid", "Choose a camera first.", .invalid); return }
        guard let device = cameraDevices().first(where: { $0.uniqueID == deviceId }) else {
            call.fail("camera-gone", "The camera you chose isn't connected, so the Desk Lab didn't switch to another one.", .unavailable); return
        }
        let fps = (call.args["fps"] as? Double) ?? Double((call.args["fps"] as? Int) ?? 10)
        let width = (call.args["width"] as? Int) ?? 480
        Task { @MainActor in
            if cameraPermission() == "not-requested" { _ = await AVCaptureDevice.requestAccess(for: .video) }
            guard cameraPermission() == "granted" else { call.fail("permission", "Camera permission is off for LocAI Senses.", .denied); return }
            let tracker = HandTracker(deviceId: deviceId)
            var frames = 0
            tracker.onFrame = { frame in frames += 1; call.chunk(frame) }
            tracker.onEnd = { [weak self] reason in
                self?.running = nil
                if reason == "camera-gone" { call.fail("camera-gone", "The camera you chose disconnected, so tracking stopped. The Desk Lab didn't switch to another camera.", .unavailable) }
                else { call.finish(["stopped": reason, "frames": frames], receiptExtra: ["count": frames]) }
            }
            call.onCancel = { tracker.end("stopped") }
            do { try tracker.start(device: device, fps: fps, width: width); self.running = tracker }
            catch { call.fail("camera", "\(error)", .unavailable) }
        }
    }
}
