// LocAI v6.8.7.3 D7 — module "objectLift" in LocAI Senses.app: the replicator's lift. On the owner's expand gesture the
// Desk Lab asks for ONE full-resolution still from the chosen camera; Vision separates the foreground objects in it
// (VNGenerateForegroundInstanceMaskRequest) and finds the hands in that same still; the object touching a hand is cut out
// with the hand trimmed away (ObjectCutout.swift) and returned as a PNG with transparency. Held in memory only: nothing
// is written to disk, and the still itself is not kept after the call.
//   standby {deviceId, purpose}  holds the close-up camera (the iPhone) connected and warm: frames arrive and are dropped;
//                                nothing is analysed and nothing is sent to the page. Starting it cold at lift time
//                                would cost a second or more.
//   release {}                   ends standby (the camera indicator turns off).
//   lift {deviceId, purpose}     one still → cut-out. Uses the standby camera when it is the same one; otherwise opens
//                                the camera for this one still. The cut-out (base64 PNG) is streamed in pieces before
//                                the result, because it is larger than one broker frame; the launcher joins them.
// Only the Desk Lab can call it (purpose "desk-lab", a per-use grant set by the launcher). TAI has no route to it.
// First-version honesty: edges around fingers are rough.
// VERIFY on the owner's Mac: probe pickup-b (still taken, object found in hand, cut-out size, time from gesture to replica).
import AVFoundation
import AppKit
import CoreImage
import Foundation
import ImageIO
import Vision

/// A broker frame holds at most 1 MiB, and a full-resolution cut-out is larger: it is sent ahead in pieces of this many
/// base64 characters (stream frames) and the launcher joins them. Still memory only; nothing is written to disk.
let LIFT_PIECE_CHARS = 512 * 1024
/// The local model's single-use slot takes at most 6 MB, so a cut-out stays under this.
let LIFT_MAX_PNG_BYTES = 5 * 1024 * 1024

/// One camera held open; frames are dropped unless a still was asked for.
final class StillCamera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let session = AVCaptureSession()
    private let output = AVCaptureVideoDataOutput()
    private let queue = DispatchQueue(label: "locai.senses.objectlift")
    private let context = CIContextHolder()
    private var waiting: [(CGImage?) -> Void] = []
    private var frames = 0
    let deviceId: String
    let startedAtMs: Double

    init(device: AVCaptureDevice) throws {
        deviceId = device.uniqueID
        startedAtMs = Date().timeIntervalSince1970 * 1000
        super.init()
        let input = try AVCaptureDeviceInput(device: device)
        guard session.canAddInput(input) else { throw ImageSourceError.unavailable("The camera could not be opened.") }
        session.addInput(input)
        if session.canSetSessionPreset(.photo) { session.sessionPreset = .photo }   // the camera's full resolution
        output.alwaysDiscardsLateVideoFrames = true
        output.setSampleBufferDelegate(self, queue: queue)
        guard session.canAddOutput(output) else { throw ImageSourceError.unavailable("The camera gave no video output.") }
        session.addOutput(output)
        queue.async { self.session.startRunning() }
    }

    /// The next frame, at full resolution, or nil when none arrives within `timeoutMs`.
    func still(timeoutMs: Int, _ done: @escaping (CGImage?) -> Void) {
        queue.async {
            var answered = false
            let once: (CGImage?) -> Void = { image in if !answered { answered = true; done(image) } }
            self.waiting.append(once)
            self.queue.asyncAfter(deadline: .now() + .milliseconds(timeoutMs)) { once(nil) }
        }
    }

    func stop() { queue.async { self.waiting.forEach { $0(nil) }; self.waiting = []; self.session.stopRunning() } }

    func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
        frames += 1
        // The first frames after a camera opens are often dark; a warm camera answers at once.
        guard !waiting.isEmpty, frames > 3, let buffer = CMSampleBufferGetImageBuffer(sample), let image = context.cgImage(buffer) else { return }
        let asked = waiting; waiting = []
        asked.forEach { $0(image) }
    }
}

/// The bones the trim follows, in pixels of a `width` x `height` grid (top-left origin).
func liftHandSegments(_ obs: VNHumanHandPoseObservation, width: Int, height: Int) -> [CutoutSegment] {
    var p: [String: (Double, Double)] = [:]
    for (j, name) in HAND_JOINTS {
        if let q = try? obs.recognizedPoint(j), q.confidence >= 0.3 { p[name] = (Double(q.location.x) * Double(width), (1 - Double(q.location.y)) * Double(height)) }
    }
    var out: [CutoutSegment] = []
    func seg(_ a: String, _ b: String) { if let x = p[a], let y = p[b] { out.append(CutoutSegment(ax: x.0, ay: x.1, bx: y.0, by: y.1)) } }
    for f in ["index", "middle", "ring", "little"] {
        seg("wrist", "\(f)MCP"); seg("\(f)MCP", "\(f)PIP"); seg("\(f)PIP", "\(f)DIP"); seg("\(f)DIP", "\(f)Tip")
    }
    seg("wrist", "thumbCMC"); seg("thumbCMC", "thumbMP"); seg("thumbMP", "thumbIP"); seg("thumbIP", "thumbTip")
    seg("indexMCP", "middleMCP"); seg("middleMCP", "ringMCP"); seg("ringMCP", "littleMCP"); seg("thumbCMC", "indexMCP")
    return out
}

/// The hand's half-thickness in grid pixels: a fraction of its palm length.
func liftBoneRadius(_ hands: [[CutoutSegment]]) -> Double {
    let palms = hands.compactMap { $0.first }.map { hypot($0.bx - $0.ax, $0.by - $0.ay) }
    guard let longest = palms.max(), longest > 0 else { return 6 }
    return max(4, longest * 0.22)
}

func encodeLiftPNG(_ image: CGImage) -> Data? {
    let out = NSMutableData()
    guard let dest = CGImageDestinationCreateWithData(out as CFMutableData, "public.png" as CFString, 1, nil) else { return nil }
    CGImageDestinationAddImage(dest, image, nil)
    return CGImageDestinationFinalize(dest) ? (out as Data) : nil
}

/// One still → the cut-out of the object in hand. Returns the broker result; `found: false` carries a reason.
func liftObject(from still: CGImage, maxSide: Int = 2048) -> [String: Any] {
    let started = Date().timeIntervalSince1970 * 1000
    var result: [String: Any] = ["found": false, "stillWidth": still.width, "stillHeight": still.height]
    let mask = VNGenerateForegroundInstanceMaskRequest()
    let handsRequest = VNDetectHumanHandPoseRequest(); handsRequest.maximumHandCount = 2
    let handler = VNImageRequestHandler(cgImage: still, orientation: .up, options: [:])
    do { try handler.perform([mask, handsRequest]) } catch { result["reason"] = "vision-failed"; return result }
    let handObs = handsRequest.results ?? []
    result["hands"] = handObs.count
    guard let observation = mask.results?.first else { result["reason"] = handObs.isEmpty ? "no-hand" : "no-object-near-hand"; return result }
    let labelsBuffer = observation.instanceMask
    CVPixelBufferLockBaseAddress(labelsBuffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(labelsBuffer, .readOnly) }
    let gw = CVPixelBufferGetWidth(labelsBuffer), gh = CVPixelBufferGetHeight(labelsBuffer), rowBytes = CVPixelBufferGetBytesPerRow(labelsBuffer)
    guard let base = CVPixelBufferGetBaseAddress(labelsBuffer), gw > 0, gh > 0 else { result["reason"] = "vision-failed"; return result }
    var labels = [UInt8](repeating: 0, count: gw * gh)
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    for y in 0..<gh { for x in 0..<gw { labels[y * gw + x] = bytes[y * rowBytes + x] } }
    let hands = handObs.map { liftHandSegments($0, width: gw, height: gh) }.filter { !$0.isEmpty }
    let radius = liftBoneRadius(hands)
    let plan = planCutout(width: gw, height: gh, labels: labels, hands: hands, boneRadius: radius)
    result["instances"] = observation.allInstances.count
    guard plan.found else { result["reason"] = plan.reason ?? "no-object-near-hand"; return result }

    // The chosen instance(s) at the still's own resolution, with transparency.
    guard let cut = try? observation.generateMaskedImage(ofInstances: IndexSet(plan.instances.map { Int($0) }), from: handler, croppedToInstancesExtent: false) else { result["reason"] = "vision-failed"; return result }
    let ci = CIImage(cvPixelBuffer: cut)
    guard let full = CIContext().createCGImage(ci, from: ci.extent) else { result["reason"] = "vision-failed"; return result }
    // Crop to the object's box (from the plan, scaled to the still), then trim the hand away along its bones.
    let sx = Double(full.width) / Double(gw), sy = Double(full.height) / Double(gh)
    let box = CGRect(x: Double(plan.x) * sx, y: Double(plan.y) * sy, width: Double(plan.width) * sx, height: Double(plan.height) * sy).integral.intersection(CGRect(x: 0, y: 0, width: full.width, height: full.height))
    guard box.width >= 8, box.height >= 8 else { result["reason"] = "only-the-hand"; return result }
    let scale = min(1.0, Double(maxSide) / Double(max(box.width, box.height)))
    let ow = max(8, Int(Double(box.width) * scale)), oh = max(8, Int(Double(box.height) * scale))
    guard let ctx = CGContext(data: nil, width: ow, height: oh, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { result["reason"] = "vision-failed"; return result }
    ctx.interpolationQuality = .high
    // CoreGraphics draws from the bottom-left; the plan and the bones are top-left.
    ctx.translateBy(x: 0, y: CGFloat(oh)); ctx.scaleBy(x: CGFloat(scale), y: CGFloat(-scale)); ctx.translateBy(x: -box.minX, y: -box.minY)
    ctx.saveGState()
    ctx.translateBy(x: 0, y: CGFloat(full.height)); ctx.scaleBy(x: 1, y: -1)
    ctx.draw(full, in: CGRect(x: 0, y: 0, width: full.width, height: full.height))
    ctx.restoreGState()
    ctx.setBlendMode(.clear); ctx.setLineCap(.round); ctx.setLineJoin(.round); ctx.setLineWidth(CGFloat(radius * 2 * (sx + sy) / 2))
    for hand in hands { for s in hand { ctx.move(to: CGPoint(x: s.ax * sx, y: s.ay * sy)); ctx.addLine(to: CGPoint(x: s.bx * sx, y: s.by * sy)) } }
    ctx.strokePath()
    guard let image = ctx.makeImage(), let png = encodeLiftPNG(image) else { result["reason"] = "vision-failed"; return result }
    // Too large for the model's slot (rare): make it again a quarter smaller.
    if png.count > LIFT_MAX_PNG_BYTES, maxSide > 512 { return liftObject(from: still, maxSide: maxSide * 3 / 4) }
    result["found"] = true
    result["cutout"] = png.base64EncodedString()
    result["width"] = ow; result["height"] = oh; result["bytes"] = png.count
    // Where the object was in the still (0–1, top-left origin), for the scan line and the peel.
    result["box"] = ["x": Double(box.minX) / Double(full.width), "y": Double(box.minY) / Double(full.height), "w": Double(box.width) / Double(full.width), "h": Double(box.height) / Double(full.height)]
    result["analyzeMs"] = Int(Date().timeIntervalSince1970 * 1000 - started)
    return result
}

final class ObjectLiftModule: BrokerModule {
    let id = "objectLift"
    let version = "1"
    private var standby: StillCamera?

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["standby", "release", "lift"], "readiness": cameraDevices().isEmpty ? "not-applicable" : "ready",
         "readinessReason": cameraDevices().isEmpty ? "No camera is connected." : "", "permission": ["camera": cameraPermission()],
         "osGating": ["minimum": "26.0"], "writes": "none", "standby": standby?.deviceId ?? ""]
    }

    func shutdown() { standby?.stop(); standby = nil }

    func invoke(_ call: BrokerCall) {
        if call.op == "release" { standby?.stop(); standby = nil; call.finish(["released": true]); return }
        guard call.op == "standby" || call.op == "lift" else { call.fail("unsupported", "objectLift has no operation \(call.op).", .invalid); return }
        guard (call.args["purpose"] as? String) == DESK_LAB_PURPOSE else { call.fail("consent", "Lifting an object runs only from the Desk Lab.", .refused); return }
        guard let deviceId = call.args["deviceId"] as? String, !deviceId.isEmpty else { call.fail("invalid", "Choose a camera first.", .invalid); return }
        guard let device = cameraDevices().first(where: { $0.uniqueID == deviceId }) else {
            call.fail("camera-gone", "That camera isn't connected.", .unavailable); return
        }
        let op = call.op
        Task { @MainActor in
            if cameraPermission() == "not-requested" { _ = await AVCaptureDevice.requestAccess(for: .video) }
            guard cameraPermission() == "granted" else { call.fail("permission", "Camera permission is off for LocAI Senses.", .denied); return }
            let asked = Date().timeIntervalSince1970 * 1000
            if op == "standby" {
                if self.standby?.deviceId == deviceId { call.finish(["standby": true, "already": true]); return }
                self.standby?.stop(); self.standby = nil
                do { self.standby = try StillCamera(device: device); call.finish(["standby": true, "already": false]) }
                catch { call.fail("camera", "\(error)", .unavailable) }
                return
            }
            let warm = self.standby?.deviceId == deviceId
            let camera: StillCamera
            if warm, let s = self.standby { camera = s } else {
                do { camera = try StillCamera(device: device) } catch { call.fail("camera", "\(error)", .unavailable); return }
            }
            camera.still(timeoutMs: 6000) { image in
                if !warm { camera.stop() }   // a camera opened for one still closes again
                guard let image else { DispatchQueue.main.async { call.fail("camera", "The camera gave no image in time.", .unavailable) }; return }
                let stillMs = Int(Date().timeIntervalSince1970 * 1000 - asked)
                var result = liftObject(from: image)
                result["stillMs"] = stillMs; result["warm"] = warm; result["camera"] = cameraKind(device)
                result["totalMs"] = Int(Date().timeIntervalSince1970 * 1000 - asked)
                // The cut-out goes ahead in pieces (see LIFT_PIECE_CHARS); the result then says how many there were.
                var pieces: [String] = []
                if let cutout = result["cutout"] as? String {
                    var start = cutout.startIndex
                    while start < cutout.endIndex {
                        let end = cutout.index(start, offsetBy: LIFT_PIECE_CHARS, limitedBy: cutout.endIndex) ?? cutout.endIndex
                        pieces.append(String(cutout[start..<end]))
                        start = end
                    }
                    result["cutout"] = nil
                    result["cutoutPieces"] = pieces.count
                }
                let found = (result["found"] as? Bool) == true
                let whole = result
                let parts = pieces
                DispatchQueue.main.async {
                    for (index, part) in parts.enumerated() { call.chunk(["cutout": part, "piece": index]) }
                    call.finish(whole, receiptExtra: ["count": found ? 1 : 0])
                }
            }
        }
    }
}
