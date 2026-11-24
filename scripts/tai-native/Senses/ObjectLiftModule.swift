// LocAI v6.8.7.3 D7 — module "objectLift" in LocAI Senses.app: the replicator's lift. On the owner's expand gesture the
// Desk Lab asks for ONE full-resolution still from the chosen camera; Vision separates the foreground objects in it
// (VNGenerateForegroundInstanceMaskRequest) and finds the hands in that same still; the object touching a hand is cut out
// with the hand trimmed away (ObjectCutout.swift) and returned as a PNG with transparency. Held in memory only: nothing
// is written to disk, and the still itself is not kept after the call.
//   standby {deviceId, purpose}  holds the close-up camera (the iPhone) connected and warm: frames arrive and are dropped;
//                                nothing is analysed and nothing is sent to the page. Starting it cold at lift time
//                                would cost a second or more.
//   release {}                   ends standby (the camera indicator turns off).
//   lift {object, purpose}       v6.8.7.3 Desk Lab rework: the picture desk memory took of a known object at rest.
//   lift {deviceId, purpose, boxOnly: true, measure: true, restPalm2}
//                                v6.8.8 D0, the Desk Lab's measuring switch: one still measured (liftMeasure), no picture.
//   lift {deviceId, purpose, focus?, mode?, boxOnly?}
//                                one still → cut-out. Uses the standby camera when it is the same one; otherwise opens
//                                the camera for this one still. The cut-out (base64 PNG) is streamed in pieces before
//                                the result, because it is larger than one broker frame; the launcher joins them.
//                                Vision separates the foreground only in the part of the still around the hand (nearest
//                                `focus`), or, with mode "framed", in the part Ty framed with both hands (`focus`).
//                                `boxOnly` reports where the object is and makes no picture.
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

/// The forearm: from the wrist, away from the knuckles, well past the edge of the part being analysed. It is trimmed
/// away like the hand (otherwise the arm stays attached to the object), but touching it does not make something "held".
func liftForearm(_ obs: VNHumanHandPoseObservation, width: Int, height: Int) -> CutoutSegment? {
    guard let w = try? obs.recognizedPoint(.wrist), let m = try? obs.recognizedPoint(.middleMCP), w.confidence >= 0.3, m.confidence >= 0.3 else { return nil }
    let wx = Double(w.location.x) * Double(width), wy = (1 - Double(w.location.y)) * Double(height)
    let mx = Double(m.location.x) * Double(width), my = (1 - Double(m.location.y)) * Double(height)
    return CutoutSegment(ax: wx, ay: wy, bx: wx + (wx - mx) * 8, by: wy + (wy - my) * 8)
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

/// Where to look, from the Desk Lab's own joints: 0–1 of the picture, top-left origin. A hint; the still's own hands decide.
func liftFocus(_ args: [String: Any]) -> CGRect? {
    guard let f = args["focus"] as? [String: Any], let x = (f["x"] as? NSNumber)?.doubleValue, let y = (f["y"] as? NSNumber)?.doubleValue,
          let w = (f["w"] as? NSNumber)?.doubleValue, let h = (f["h"] as? NSNumber)?.doubleValue, w > 0, h > 0 else { return nil }
    let box = CGRect(x: max(0, min(1, x)), y: max(0, min(1, y)), width: min(1, w), height: min(1, h)).intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
    return box.isNull || box.isEmpty ? nil : box
}

/// How far past a hand's joints its part of the still reaches, in palm lengths (wrist to middle knuckle).
let LIFT_REACH_PALMS = 2.2

/// One still → the object, cut out. The whole still is searched only for hands; Vision then separates the foreground in
/// ONE part of it (ObjectCutout.swift `cutoutRegion`), so the cut-out can never be the whole desk:
///   held (default)  the part around a hand: the hand nearest `focus` when the page gave one (where Ty's hand was at the
///                   gesture, 0–1 of the picture, top-left origin), else each hand in turn, largest first;
///   framed          the part Ty framed with both hands (`focus`), a little widened.
/// `boxOnly`: say where the object is and make no picture (the Desk Lab's border around what it has found).
/// Returns the broker result; `found: false` carries a reason.
func liftObject(from still: CGImage, focus: CGRect? = nil, framed: Bool = false, boxOnly: Bool = false) -> [String: Any] {
    let started = Date().timeIntervalSince1970 * 1000
    let W = still.width, H = still.height
    var result: [String: Any] = ["found": false, "stillWidth": W, "stillHeight": H]
    let handsRequest = VNDetectHumanHandPoseRequest(); handsRequest.maximumHandCount = 2
    do { try VNImageRequestHandler(cgImage: still, orientation: .up, options: [:]).perform([handsRequest]) } catch { result["reason"] = "vision-failed"; return result }
    let handObs = handsRequest.results ?? []
    result["hands"] = handObs.count
    var regions: [CutoutRegion] = []
    if framed {
        if let f = focus {
            let x0 = Double(f.minX) * Double(W), y0 = Double(f.minY) * Double(H), x1 = Double(f.maxX) * Double(W), y1 = Double(f.maxY) * Double(H)
            if let r = cutoutRegion(minX: x0, minY: y0, maxX: x1, maxY: y1, pad: max(x1 - x0, y1 - y0) * 0.06, imageWidth: W, imageHeight: H) { regions = [r] }
        }
    } else {
        var ranked: [(region: CutoutRegion, rank: Double)] = []
        for obs in handObs {
            var xs: [Double] = [], ys: [Double] = []
            var wrist: (Double, Double)? = nil, knuckle: (Double, Double)? = nil
            for (j, name) in HAND_JOINTS {
                if let q = try? obs.recognizedPoint(j), q.confidence >= 0.3 {
                    let x = Double(q.location.x) * Double(W), y = (1 - Double(q.location.y)) * Double(H)
                    xs.append(x); ys.append(y)
                    if name == "wrist" { wrist = (x, y) }
                    if name == "middleMCP" { knuckle = (x, y) }
                }
            }
            guard let w = wrist, let k = knuckle, let x0 = xs.min(), let x1 = xs.max(), let y0 = ys.min(), let y1 = ys.max() else { continue }
            let palm = hypot(k.0 - w.0, k.1 - w.1)
            guard palm > 4, let region = cutoutRegion(minX: x0, minY: y0, maxX: x1, maxY: y1, pad: palm * LIFT_REACH_PALMS, imageWidth: W, imageHeight: H) else { continue }
            var rank = -palm   // no hint from the page: the larger hand first
            if let f = focus { rank = hypot((x0 + x1) / 2 - Double(f.midX) * Double(W), (y0 + y1) / 2 - Double(f.midY) * Double(H)) }
            ranked.append((region: region, rank: rank))
        }
        ranked.sort { $0.rank < $1.rank }
        regions = ranked.map { $0.region }
    }
    guard !regions.isEmpty else { result["reason"] = framed ? "no-clear-object" : "no-hand"; return result }
    var miss = "no-object-near-hand"
    for region in regions.prefix(2) {
        guard let part = still.cropping(to: CGRect(x: region.x, y: region.y, width: region.width, height: region.height)) else { continue }
        var found = liftFromRegion(part, framed: framed, boxOnly: boxOnly, maxSide: 2048)
        if let n = found["instances"] { result["instances"] = n }
        guard (found["found"] as? Bool) == true else { if let r = found["reason"] as? String { miss = r }; continue }
        // The box is reported in the whole still (0–1, top-left origin), for the border, the scan line and the peel.
        if let b = found["box"] as? [String: Double] {
            found["box"] = ["x": (Double(region.x) + (b["x"] ?? 0) * Double(region.width)) / Double(W), "y": (Double(region.y) + (b["y"] ?? 0) * Double(region.height)) / Double(H),
                            "w": (b["w"] ?? 0) * Double(region.width) / Double(W), "h": (b["h"] ?? 0) * Double(region.height) / Double(H)]
        }
        for (key, value) in found { result[key] = value }
        result["regionWidth"] = region.width; result["regionHeight"] = region.height
        result["analyzeMs"] = Int(Date().timeIntervalSince1970 * 1000 - started)
        return result
    }
    result["reason"] = miss
    return result
}

/// v6.8.8 D0, the Desk Lab's measuring switch: one close-up still measured the four ways of deskMeasureSide
/// (DeskVision.swift) around the largest hand in it, the crop grown from that hand as the desk camera's is
/// (DESK_SIDES_CROP_PALMS). No picture is made or kept: `found` is false and `measure` holds numbers and reason codes
/// only. The still is first scaled to at most 1920 pixels a side. The object's area at rest is not known on this camera,
/// so `restPalm2` (its area at rest in square palm lengths, from the desk camera's try) times this hand's palm squared
/// stands in for it. Misses: "vision-failed", "no-hand", "no-size" (no `restPalm2`).
func liftMeasure(from full: CGImage, restPalm2: Double) -> [String: Any] {
    let still = deskScaled(full, maxSide: 1920)
    let W = still.width, H = still.height
    var result: [String: Any] = ["found": false, "stillWidth": full.width, "stillHeight": full.height, "hands": 0]
    let handsRequest = VNDetectHumanHandPoseRequest(); handsRequest.maximumHandCount = 2
    do { try VNImageRequestHandler(cgImage: still, orientation: .up, options: [:]).perform([handsRequest]) } catch { result["reason"] = "vision-failed"; return result }
    let observations = handsRequest.results ?? []
    result["hands"] = observations.count
    // each hand's joints as the Desk Lab's track sends them: 0–1 of the picture, top-left origin, with confidence
    let hands: [[String: [Double]]] = observations.map { o in
        var j: [String: [Double]] = [:]
        for (name, key) in HAND_JOINTS { if let q = try? o.recognizedPoint(name) { j[key] = [Double(q.location.x), 1 - Double(q.location.y), Double(q.confidence)] } }
        return j
    }
    guard let hand = hands.compactMap({ deskPalm($0, width: W, height: H) }).max(by: { $0.palm < $1.palm }) else { result["reason"] = "no-hand"; return result }
    guard restPalm2 > 0 else { result["reason"] = "no-size"; return result }
    let grow = hand.palm * DESK_SIDES_CROP_PALMS
    let crop = CGRect(x: hand.x0 - grow, y: hand.y0 - grow, width: hand.x1 - hand.x0 + grow * 2, height: hand.y1 - hand.y0 + grow * 2)
    var m = deskMeasureSide(in: still, crop: crop, zones: deskHandZones(hands, width: W, height: H), restArea: restPalm2 * hand.palm * hand.palm, gridPerPixel: 1, palm: hand.palm)
    m["hands"] = observations.count
    result["measure"] = m
    return result
}

/// One part of the still → the object in it. `box` is 0–1 of this part.
func liftFromRegion(_ image: CGImage, framed: Bool, boxOnly: Bool, maxSide: Int) -> [String: Any] {
    var result: [String: Any] = ["found": false]
    let mask = VNGenerateForegroundInstanceMaskRequest()
    let handsRequest = VNDetectHumanHandPoseRequest(); handsRequest.maximumHandCount = 2
    let handler = VNImageRequestHandler(cgImage: image, orientation: .up, options: [:])
    do { try handler.perform([mask, handsRequest]) } catch { result["reason"] = "vision-failed"; return result }
    let handObs = handsRequest.results ?? []
    guard let observation = mask.results?.first else { result["reason"] = framed ? "no-clear-object" : "no-object-near-hand"; return result }
    let labelsBuffer = observation.instanceMask
    CVPixelBufferLockBaseAddress(labelsBuffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(labelsBuffer, .readOnly) }
    let gw = CVPixelBufferGetWidth(labelsBuffer), gh = CVPixelBufferGetHeight(labelsBuffer), rowBytes = CVPixelBufferGetBytesPerRow(labelsBuffer)
    guard let base = CVPixelBufferGetBaseAddress(labelsBuffer), gw > 0, gh > 0 else { result["reason"] = "vision-failed"; return result }
    var labels = [UInt8](repeating: 0, count: gw * gh)
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    for y in 0..<gh { for x in 0..<gw { labels[y * gw + x] = bytes[y * rowBytes + x] } }
    let hands = handObs.map { liftHandSegments($0, width: gw, height: gh) }.filter { !$0.isEmpty }
    let forearms = handObs.compactMap { liftForearm($0, width: gw, height: gh) }
    let radius = liftBoneRadius(hands)
    let plan = planCutout(width: gw, height: gh, labels: labels, hands: hands, boneRadius: radius, framed: framed, trimOnly: forearms)
    result["instances"] = observation.allInstances.count
    guard plan.found else { result["reason"] = plan.reason ?? "no-object-near-hand"; return result }
    if boxOnly {
        result["found"] = true
        result["box"] = ["x": Double(plan.x) / Double(gw), "y": Double(plan.y) / Double(gh), "w": Double(plan.width) / Double(gw), "h": Double(plan.height) / Double(gh)]
        return result
    }

    // The chosen instance(s) at the still's own resolution, with transparency.
    guard let cut = try? observation.generateMaskedImage(ofInstances: IndexSet(plan.instances.map { Int($0) }), from: handler, croppedToInstancesExtent: false) else { result["reason"] = "vision-failed"; return result }
    let ci = CIImage(cvPixelBuffer: cut)
    guard let full = CIContext().createCGImage(ci, from: ci.extent) else { result["reason"] = "vision-failed"; return result }
    // Crop to the object's box (from the plan, scaled to this part), then trim the hand away along its bones.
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
    for hand in hands + [forearms] { for s in hand { ctx.move(to: CGPoint(x: s.ax * sx, y: s.ay * sy)); ctx.addLine(to: CGPoint(x: s.bx * sx, y: s.by * sy)) } }
    ctx.strokePath()
    guard let drawn = ctx.makeImage(), let png = encodeLiftPNG(drawn) else { result["reason"] = "vision-failed"; return result }
    // Too large for the model's slot (rare): make it again a quarter smaller.
    if png.count > LIFT_MAX_PNG_BYTES, maxSide > 512 { return liftFromRegion(image, framed: framed, boxOnly: boxOnly, maxSide: maxSide * 3 / 4) }
    result["found"] = true
    result["cutout"] = png.base64EncodedString()
    result["width"] = ow; result["height"] = oh; result["bytes"] = png.count
    result["box"] = ["x": Double(box.minX) / Double(full.width), "y": Double(box.minY) / Double(full.height), "w": Double(box.width) / Double(full.width), "h": Double(box.height) / Double(full.height)]
    return result
}

/// v6.8.8.1 Gate A: one scan input written 0600 into the exchange directory under a random name; returns the name.
/// The launcher hands the file to LocAI Shape and deletes it when the scan ends.
func writeScanFile(_ data: Data, _ suffix: String) -> String? {
    guard !sensesExchangeDir.isEmpty else { return nil }
    let name = "scan-" + (0..<9).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined() + suffix
    let path = URL(fileURLWithPath: sensesExchangeDir).appendingPathComponent(name).path
    return FileManager.default.createFile(atPath: path, contents: data, attributes: [.posixPermissions: 0o600]) ? name : nil
}

/// v6.8.8.1 Gate A: the object's outline over its context copy, one grey byte per pixel (255 inside), as a PNG: the
/// cut-out's own transparency drawn where the cut-out sat. Nil when the cut-out cannot be read.
func scanMaskPNG(cutout: Data, pictureRect: CGRect, contextRect: CGRect, width w: Int, height h: Int) -> Data? {
    guard let source = CGImageSourceCreateWithData(cutout as CFData, nil), let cut = CGImageSourceCreateImageAtIndex(source, 0, nil),
          let rgba = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
          let base = rgba.data else { return nil }
    let k = Double(w) / Double(contextRect.width), l = Double(h) / Double(contextRect.height)
    let left = (Double(pictureRect.minX) - Double(contextRect.minX)) * k, top = (Double(pictureRect.minY) - Double(contextRect.minY)) * l
    let pw = Double(pictureRect.width) * k, ph = Double(pictureRect.height) * l
    rgba.interpolationQuality = .high
    rgba.draw(cut, in: CGRect(x: left, y: Double(h) - top - ph, width: pw, height: ph))   // CoreGraphics counts rows from the bottom
    let bytes = base.assumingMemoryBound(to: UInt8.self), rowBytes = rgba.bytesPerRow
    var grey = [UInt8](repeating: 0, count: w * h)
    for y in 0..<h { for x in 0..<w { grey[y * w + x] = bytes[y * rowBytes + x * 4 + 3] } }
    guard let provider = CGDataProvider(data: Data(grey) as CFData),
          let image = CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.none.rawValue), provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent) else { return nil }
    return encodeLiftPNG(image)
}

final class ObjectLiftModule: BrokerModule {
    let id = "objectLift"
    let version = "1"
    private var standby: StillCamera?

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["standby", "release", "lift", "scanInputs"], "readiness": cameraDevices().isEmpty ? "not-applicable" : "ready",
         "readinessReason": cameraDevices().isEmpty ? "No camera is connected." : "", "permission": ["camera": cameraPermission()],
         "osGating": ["minimum": "26.0"], "writes": "none", "standby": standby?.deviceId ?? ""]
    }

    func shutdown() { standby?.stop(); standby = nil }

    /// v6.8.8.1 Gate A: what a scan of a known object is given, as files in the exchange directory (never in a frame).
    ///   way "cutout":  the at-rest cut-out as kept (PNG with transparency; LocAI Shape sets it on a neutral grey);
    ///   way "context": the frame around the object (no transparency) and the object's outline over it as a grey mask.
    /// Nothing is opened or captured: both come from what desk memory kept when the object came to rest.
    private func scanInputs(_ call: BrokerCall) {
        guard let object = (call.args["object"] as? NSNumber)?.intValue, let p = DeskPictures.shared.get(object) else { call.finish(["found": false, "reason": "no-picture"]); return }
        let way = (call.args["way"] as? String) ?? "cutout"
        if way == "cutout" {
            guard let file = writeScanFile(p.png, "-in.png") else { call.fail("unavailable", "The picture could not be handed to LocAI.", .unavailable); return }
            call.finish(["found": true, "way": way, "file": file, "width": p.width, "height": p.height, "bytes": p.png.count, "stillWidth": p.stillWidth, "stillHeight": p.stillHeight])
            return
        }
        guard way == "context" else { call.fail("invalid", "A scan input is the cut-out or its context.", .invalid); return }
        guard let context = p.context, !p.contextRect.isNull, !p.pictureRect.isNull else { call.finish(["found": false, "reason": "no-context"]); return }
        guard let png = encodeLiftPNG(context), let mask = scanMaskPNG(cutout: p.png, pictureRect: p.pictureRect, contextRect: p.contextRect, width: context.width, height: context.height),
              let file = writeScanFile(png, "-in.png"), let maskFile = writeScanFile(mask, "-mask.png") else { call.fail("unavailable", "The picture could not be handed to LocAI.", .unavailable); return }
        call.finish(["found": true, "way": way, "file": file, "mask": maskFile, "width": context.width, "height": context.height, "bytes": png.count, "stillWidth": p.stillWidth, "stillHeight": p.stillHeight])
    }

    func invoke(_ call: BrokerCall) {
        if call.op == "release" { standby?.stop(); standby = nil; call.finish(["released": true]); return }
        guard call.op == "standby" || call.op == "lift" || call.op == "scanInputs" else { call.fail("unsupported", "objectLift has no operation \(call.op).", .invalid); return }
        guard (call.args["purpose"] as? String) == DESK_LAB_PURPOSE else { call.fail("consent", "Lifting an object runs only from the Desk Lab.", .refused); return }
        if call.op == "scanInputs" { scanInputs(call); return }
        // v6.8.7.3 Desk Lab rework (D5): the copy of an object the desk already knows comes from the picture desk memory
        // took of it at rest, with no hand on it (DeskVision.swift). No camera is opened and no still is taken.
        if call.op == "lift", let object = (call.args["object"] as? NSNumber)?.intValue {
            guard let p = DeskPictures.shared.get(object) else { call.finish(["found": false, "reason": "no-picture", "stillWidth": 0, "stillHeight": 0, "hands": 0, "stillMs": 0, "totalMs": 0, "warm": true, "camera": "desk-memory"]); return }
            let cutout = p.png.base64EncodedString()
            var count = 0, start = cutout.startIndex
            while start < cutout.endIndex {
                let end = cutout.index(start, offsetBy: LIFT_PIECE_CHARS, limitedBy: cutout.endIndex) ?? cutout.endIndex
                call.chunk(["cutout": String(cutout[start..<end]), "piece": count]); count += 1; start = end
            }
            call.finish(["found": true, "cutoutPieces": count, "width": p.width, "height": p.height, "bytes": p.png.count, "box": p.box, "stillWidth": p.stillWidth, "stillHeight": p.stillHeight,
                         "hands": 0, "stillMs": 0, "analyzeMs": 0, "totalMs": 0, "warm": true, "camera": "desk-memory"], receiptExtra: ["count": 1])
            return
        }
        guard let deviceId = call.args["deviceId"] as? String, !deviceId.isEmpty else { call.fail("invalid", "Choose a camera first.", .invalid); return }
        guard let device = cameraDevices().first(where: { $0.uniqueID == deviceId }) else {
            call.fail("camera-gone", "That camera isn't connected.", .unavailable); return
        }
        let op = call.op
        let focus = liftFocus(call.args)
        let framed = (call.args["mode"] as? String) == "framed"
        let boxOnly = (call.args["boxOnly"] as? Bool) == true
        // v6.8.8 D0, the Desk Lab's measuring switch: measure the still instead of cutting it (liftMeasure; no picture)
        let measure = (call.args["measure"] as? Bool) == true
        let restPalm2 = (call.args["restPalm2"] as? NSNumber)?.doubleValue ?? -1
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
                var result = measure ? liftMeasure(from: image, restPalm2: restPalm2) : liftObject(from: image, focus: focus, framed: framed, boxOnly: boxOnly)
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
