// LocAI v6.8.5 M6 — module "imageSource" in LocAI Senses.app: the swappable image-source layer (ImageSourceContract v1,
// Swift counterpart of src/utils/tai/contracts/imageSource.ts).
//
// A source declares an id, a kind (drop, screen or camera), its consent requirement and readiness, and still() and
// frames(). Vision (VisionModule.swift) and any future image-capable brain consume only this layer and never know where
// the pixels came from. Pixels stay in memory: a dropped image is read from the 0700 exchange directory and that file is
// deleted at once; screen and camera images are never written to disk.
//
// TAI's camera policy is defined here once for Swift (TAI_CAMERA_USE) and once in src/utils/tai/cameraPolicy.ts; a test
// asserts they agree. TAI cannot use the camera on his own: the only camera captures this app performs are the owner's
// Acceptance smoke (purpose "owner-smoke") and, from v6.8.5.1, the owner's Look click in Test Lab (purpose "owner-look").
// Each is one still; the purpose comes from the launcher's consent grant, never from the caller. frames() is refused.
//
// v6.8.5.1 — `look` (#59): one still from the camera or an owner-chosen window/display, encoded as JPEG (longest side
// at most 2,048 px) and written 0600 into the exchange directory for the launcher, which reads and deletes it at once
// and hands it to the local Qwen worker. This app keeps nothing.
//
// Every API marked VERIFY sits in one adapter function, so a compile error is a one-function fix.

import AVFoundation
import CoreGraphics
import CoreImage
import Foundation
import ImageIO
import ScreenCaptureKit

/// TAI may not use the camera on his own. Only the owner's Acceptance camera smoke or Look click may capture one still.
let TAI_CAMERA_USE = false
let CAMERA_SMOKE_PURPOSE = "owner-smoke"
let CAMERA_LOOK_PURPOSE = "owner-look"
let CAMERA_MAX_FPS = 2.0
let LOOK_MAX_SIDE = 2048

/// Set by main.swift: `<socket dir>/x`, created 0700 by the launcher. Dropped images arrive here.
var sensesExchangeDir = ""

enum ImageSourceError: Error { case refused(String), unavailable(String), invalid(String) }

protocol ImageSource: AnyObject {
    var id: String { get }
    var kind: String { get }          // "drop" | "screen" | "camera"
    var consent: String { get }       // "owner-provided" | "each-capture" | "owner-initiated-only"
    func readiness() -> (state: String, detail: String)
    /// One image, in memory.
    func still(_ args: [String: Any]) async throws -> CGImage
    /// A bounded stream of frames, in memory only.
    func frames(_ args: [String: Any], maxFrames: Int, onFrame: @escaping (CGImage) -> Void) async throws
}

// ── drop: an image the owner gave TAI ─────────────────────────────────────────────────────────────
final class DropSource: ImageSource {
    let id = "drop", kind = "drop", consent = "owner-provided"
    func readiness() -> (state: String, detail: String) { sensesExchangeDir.isEmpty ? ("unavailable", "No exchange directory.") : ("ready", "") }
    func still(_ args: [String: Any]) async throws -> CGImage {
        guard let path = args["path"] as? String else { throw ImageSourceError.invalid("drop needs the exchange path of the image.") }
        let url = URL(fileURLWithPath: path).standardizedFileURL
        guard !sensesExchangeDir.isEmpty, url.deletingLastPathComponent().path == URL(fileURLWithPath: sensesExchangeDir).standardizedFileURL.path else {
            throw ImageSourceError.refused("Dropped images are read only from LocAI's exchange directory.")
        }
        defer { try? FileManager.default.removeItem(at: url) }   // the bytes are not kept
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
            throw ImageSourceError.invalid("The dropped file is not a readable image.")
        }
        return image
    }
    func frames(_ args: [String: Any], maxFrames: Int, onFrame: @escaping (CGImage) -> Void) async throws { throw ImageSourceError.refused("A dropped image has no frames.") }
}

// ── screen: one capture of an owner-chosen display or window ─────────────────────────────────────
/// VERIFY (SDK 26.5): CGPreflightScreenCaptureAccess / CGRequestScreenCaptureAccess.
func screenPermission() -> String { CGPreflightScreenCaptureAccess() ? "granted" : "not-granted" }

/// VERIFY: SCShareableContent, SCContentFilter, SCStreamConfiguration, SCScreenshotManager.captureImage (macOS 14+).
func screenTargets() async throws -> [[String: Any]] {
    let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
    let displays: [[String: Any]] = content.displays.map { ["kind": "display", "id": "display-\($0.displayID)", "label": "Display \($0.displayID)", "width": $0.width, "height": $0.height] }
    let shown = content.windows.filter { $0.isOnScreen && $0.frame.width >= 80 && $0.frame.height >= 60 }.prefix(60)
    // Owner-Mac round 3: iPhone Mirroring may own more than one window; only the largest one on a display is offered.
    let mirrors = shown.filter { isIPhoneMirroring($0.owningApplication?.bundleIdentifier) }
    let mirror = preferredWindowIndex(frames: mirrors.map { $0.frame }, displays: content.displays.map { $0.frame }).map { mirrors[mirrors.startIndex + $0].windowID }
    let windows: [[String: Any]] = shown.filter { !isIPhoneMirroring($0.owningApplication?.bundleIdentifier) || $0.windowID == mirror }.map {
        // v6.8.6 Gate F: the iPhone Mirroring app's window is a named, look-only target (no clicks or typing into the phone).
        isIPhoneMirroring($0.owningApplication?.bundleIdentifier)
            ? ["kind": "window", "id": "window-\($0.windowID)", "label": "iPhone Mirroring", "named": "iphone-mirroring"]
            : ["kind": "window", "id": "window-\($0.windowID)", "label": "\($0.owningApplication?.applicationName ?? "App") — \($0.title ?? "Untitled")", "title": $0.title ?? "", "applicationBundleId": $0.owningApplication?.bundleIdentifier ?? "", "pid": Int($0.owningApplication?.processID ?? 0)]
    }
    return displays + windows
}
/// v6.8.5.3 Gate E corrective (owner-Mac): the output buffer is the selected content's own size in PIXELS — its point
/// rect times that display's point-to-pixel scale — never a fixed 2×. A fixed 2× on a 1× display (e.g. 3440×1440 points
/// at scale 1) asked for a 6880×2880 buffer; ScreenCaptureKit drew the 3440×1440 content unscaled in its top-left corner
/// and the rest stayed black, so Qwen saw a quarter-size screen. Very large content is reduced proportionally (scalesToFit,
/// aspect preserved) so the buffer stays bounded; the encoder then caps the longest side at LOOK_MAX_SIDE as before.
let SCREEN_CAPTURE_MAX_SIDE = 8192
/// A capture size LocAI can turn into a pixel buffer: finite, positive, and below an absurd bound (100,000 points).
func screenRectUsable(widthPt: Double, heightPt: Double) -> Bool {
    widthPt.isFinite && heightPt.isFinite && widthPt >= 1 && heightPt >= 1 && widthPt <= 100_000 && heightPt <= 100_000
}
func screenCaptureSize(contentWidthPt: Double, contentHeightPt: Double, pointPixelScale: Double, maxSide: Int = SCREEN_CAPTURE_MAX_SIDE) -> (width: Int, height: Int, reduced: Bool) {
    let scale = pointPixelScale.isFinite && pointPixelScale > 0 ? pointPixelScale : 1
    let w = max(1.0, (contentWidthPt * scale).rounded()), h = max(1.0, (contentHeightPt * scale).rounded())
    let fit = min(1.0, Double(maxSide) / max(w, h))
    return (max(1, Int((w * fit).rounded())), max(1, Int((h * fit).rounded())), fit < 1)
}

/// VERIFY (SDK 26.5): SCContentFilter.contentRect / pointPixelScale, SCStreamConfiguration.scalesToFit /
/// preservesAspectRatio (macOS 14+). Returns the image and privacy-safe geometry scalars (no titles, no pixels).
func screenCapture(target: String) async throws -> (image: CGImage, geometry: [String: Any]) {
    let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
    let config = SCStreamConfiguration()
    let filter: SCContentFilter, kind: String
    var crop: CGRect? = nil
    if target.hasPrefix("window-"), let id = UInt32(target.dropFirst(7)), let w = content.windows.first(where: { $0.windowID == id }) {
        // Owner-Mac round 3 (ScreenGeometry.swift): the window filter's own display lookup aborted LocAI Senses for the
        // iPhone Mirroring window. Find the display here; refuse a window on none; capture iPhone Mirroring as its display
        // with only that window included, cropped to the window (VERIFY on the owner's Mac).
        guard let di = displayIndexHolding(window: w.frame, displays: content.displays.map { $0.frame }) else {
            throw ImageSourceError.unavailable("That window is not on a display LocAI can capture right now.")
        }
        // v6.8.7 R3 (owner crash LocAISenses-2026-11-11-100536.ips): the window-only filter initializer also asserted in
        // SLSGetDisplaysWithRect for an ordinary Chrome window (SIGABRT). Every window now uses the path that round 3 proved
        // for iPhone Mirroring: its display, including only that window, cropped to the window. No display, no capture.
        let d = content.displays[di]
        guard let c = windowCropOnDisplay(window: w.frame, display: d.frame) else { throw ImageSourceError.unavailable("That window is not on a display right now.") }
        filter = SCContentFilter(display: d, including: [w]); crop = c
        kind = "window"
    } else if target.hasPrefix("display-"), let id = UInt32(target.dropFirst(8)), let d = content.displays.first(where: { $0.displayID == id }) {
        filter = SCContentFilter(display: d, excludingWindows: []); kind = "display"
    } else { throw ImageSourceError.invalid("Choose a display or window that is on screen now.") }
    let rect = crop ?? filter.contentRect, scale = Double(filter.pointPixelScale)
    // Owner-Mac round 2: capturing the iPhone Mirroring window stopped LocAI Senses. A content rect that is empty or
    // not a finite size would trap in the Int conversions below (VERIFY which); refuse it instead of crashing.
    guard screenRectUsable(widthPt: Double(rect.width), heightPt: Double(rect.height)) else {
        throw ImageSourceError.unavailable("This \(kind) reports no usable size to capture (\(rect.width) × \(rect.height) points).")
    }
    let size = screenCaptureSize(contentWidthPt: Double(rect.width), contentHeightPt: Double(rect.height), pointPixelScale: scale)
    config.width = size.width; config.height = size.height
    config.scalesToFit = size.reduced
    config.preservesAspectRatio = true
    config.showsCursor = false
    if let crop { config.sourceRect = crop }
    let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
    let geometry: [String: Any] = ["targetKind": kind, "contentWidthPt": Int(rect.width.rounded()), "contentHeightPt": Int(rect.height.rounded()),
                                   "pointPixelScale": scale, "outputWidth": size.width, "outputHeight": size.height, "reduced": size.reduced,
                                   "imageWidth": image.width, "imageHeight": image.height]
    return (image, geometry)
}

final class ScreenSource: ImageSource {
    let id = "screen", kind = "screen", consent = "each-capture"
    /// Geometry of the last still, read once by the look operation on the same main-actor task.
    var lastGeometry: [String: Any]? = nil
    func readiness() -> (state: String, detail: String) { ("ready", screenPermission() == "granted" ? "" : "macOS will ask for Screen Recording the first time.") }
    func still(_ args: [String: Any]) async throws -> CGImage {
        guard let target = args["target"] as? String, target.count <= 40 else { throw ImageSourceError.invalid("Choose a display or window to capture.") }
        if screenPermission() != "granted" { _ = CGRequestScreenCaptureAccess() }
        lastGeometry = nil
        let shot = try await screenCapture(target: target)
        lastGeometry = shot.geometry
        return shot.image
    }
    func frames(_ args: [String: Any], maxFrames: Int, onFrame: @escaping (CGImage) -> Void) async throws { throw ImageSourceError.refused("Continuous screen capture is not part of LocAI.") }
}

// ── camera: built, not enabled for TAI on his own ────────────────────────────────────────────────
/// VERIFY (macOS 26): device type names for built-in, external (USB), Continuity Camera and (v6.8.6 Gate F) Desk View.
func cameraDeviceTypes() -> [AVCaptureDevice.DeviceType] { [.builtInWideAngleCamera, .external, .continuityCamera, .deskViewCamera] }
/// VERIFY (macOS 26): the iPhone Mirroring app's bundle identifier.
let IPHONE_MIRRORING_BUNDLE_IDS: Set<String> = ["com.apple.ScreenContinuity"]
func isIPhoneMirroring(_ bundleId: String?) -> Bool { bundleId.map { IPHONE_MIRRORING_BUNDLE_IDS.contains($0) } ?? false }
func cameraDevices() -> [AVCaptureDevice] {
    AVCaptureDevice.DiscoverySession(deviceTypes: cameraDeviceTypes(), mediaType: .video, position: .unspecified).devices
}
func cameraPermission() -> String {
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized: return "granted"
    case .notDetermined: return "not-requested"
    default: return "denied"
    }
}
func cameraKind(_ d: AVCaptureDevice) -> String {
    d.deviceType == .deskViewCamera ? "desk-view" : d.deviceType == .continuityCamera ? "continuity" : d.deviceType == .external ? "external" : "built-in"
}

/// Captures still images and bounded frames from one camera in memory. The session stops as soon as it is done, so
/// macOS's camera indicator turns off (VERIFY on the Mac).
final class CameraCapture: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let session = AVCaptureSession()
    private let output = AVCaptureVideoDataOutput()
    private let queue = DispatchQueue(label: "locai.senses.camera")
    private var wanted = 0, delivered = 0, lastAt = 0.0, minGapMs = 0.0
    private var onFrame: ((CGImage) -> Void)?
    private var done: CheckedContinuation<Void, Error>?
    private let context = CIContextHolder()

    func capture(device: AVCaptureDevice, frames: Int, maxFps: Double, onFrame: @escaping (CGImage) -> Void) async throws {
        let input = try AVCaptureDeviceInput(device: device)
        guard session.canAddInput(input) else { throw ImageSourceError.unavailable("The camera could not be opened.") }
        session.addInput(input)
        output.alwaysDiscardsLateVideoFrames = true
        output.setSampleBufferDelegate(self, queue: queue)
        guard session.canAddOutput(output) else { throw ImageSourceError.unavailable("The camera gave no video output.") }
        session.addOutput(output)
        wanted = max(1, frames); minGapMs = 1000 / max(0.1, min(maxFps, CAMERA_MAX_FPS)); self.onFrame = onFrame
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            queue.async {
                self.done = c
                self.session.startRunning()
                // Bounded: no frame in 8 s stops the camera and fails the call (the indicator must not stay on).
                self.queue.asyncAfter(deadline: .now() + 8) {
                    guard let pending = self.done else { return }
                    self.done = nil; self.session.stopRunning()
                    pending.resume(throwing: ImageSourceError.unavailable("The camera gave no image within 8 seconds."))
                }
            }
        }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
        let now = Date().timeIntervalSince1970 * 1000
        guard delivered < wanted, now - lastAt >= minGapMs, let buffer = CMSampleBufferGetImageBuffer(sample), let image = context.cgImage(buffer) else { return }
        lastAt = now; delivered += 1
        onFrame?(image)
        if delivered >= wanted {
            session.stopRunning()
            let c = done; done = nil
            c?.resume()
        }
    }
}
/// VERIFY: CoreImage conversion of a camera pixel buffer.
final class CIContextHolder {
    private let ctx = CIContext()
    func cgImage(_ buffer: CVPixelBuffer) -> CGImage? {
        let ci = CIImage(cvPixelBuffer: buffer)
        return ctx.createCGImage(ci, from: ci.extent)
    }
}

final class CameraSource: ImageSource {
    let id = "camera", kind = "camera", consent = "owner-initiated-only"
    func readiness() -> (state: String, detail: String) {
        cameraDevices().isEmpty ? ("not-applicable", "No camera is connected.") : ("built-not-enabled", "Built; TIA cannot use the camera on her own. Only your camera smoke or Look click takes one still.")
    }
    private func device(_ args: [String: Any]) throws -> AVCaptureDevice {
        let all = cameraDevices()
        guard !all.isEmpty else { throw ImageSourceError.unavailable("No camera is connected.") }
        // v6.8.6.4 Gate 4 (TAI12): a camera that was chosen and has since disappeared is reported, never silently
        // replaced by another camera. Only a request that named no camera uses the first one.
        if let id = args["deviceId"] as? String, !id.isEmpty {
            guard let d = all.first(where: { $0.uniqueID == id }) else { throw ImageSourceError.unavailable("The camera you chose is no longer connected, so I didn't switch to another one. Nothing was captured.") }
            return d
        }
        return all[0]
    }
    func still(_ args: [String: Any]) async throws -> CGImage {
        // The two exceptions to TAI_CAMERA_USE == false, both one still on an owner action: the Acceptance camera smoke
        // and the Look click. The launcher sets the purpose from its consent grant.
        let purpose = args["purpose"] as? String
        guard TAI_CAMERA_USE || purpose == CAMERA_SMOKE_PURPOSE || purpose == CAMERA_LOOK_PURPOSE else {
            throw ImageSourceError.refused("TIA cannot use the camera on her own. Only the owner's camera smoke or Look click can take one still.")
        }
        let d = try device(args)
        if cameraPermission() == "not-requested" { guard await AVCaptureDevice.requestAccess(for: .video) else { throw ImageSourceError.refused("Camera permission was not given.") } }
        guard cameraPermission() == "granted" else { throw ImageSourceError.refused("Camera permission is off for LocAI Senses.") }
        var still: CGImage?
        // v6.8.8.2 Gate F (F3.2): a warmed capture (the launcher's second try after an empty frame) lets the camera settle,
        // keeping the last of `warmFrames` frames (1…8); otherwise the first frame, as before.
        let frames = min(8, max(1, (args["warmFrames"] as? Int) ?? 1))
        try await CameraCapture().capture(device: d, frames: frames, maxFps: CAMERA_MAX_FPS) { still = $0 }
        guard let image = still else { throw ImageSourceError.unavailable("The camera returned no image.") }
        return image
    }
    func frames(_ args: [String: Any], maxFrames: Int, onFrame: @escaping (CGImage) -> Void) async throws {
        guard TAI_CAMERA_USE else { throw ImageSourceError.refused("TIA cannot use the camera in this version; camera frames are built but not enabled.") }
        try await CameraCapture().capture(device: try device(args), frames: min(maxFrames, 20), maxFps: CAMERA_MAX_FPS, onFrame: onFrame)
    }
}

// ── look: one still handed to LocAI for the local Qwen model (v6.8.5.1) ─────────────────────────
/// VERIFY (SDK 26.5): CGContext redraw (drops alpha, device RGB) and ImageIO JPEG encoding in memory.
func encodeLookJPEG(_ image: CGImage, maxSide: Int = LOOK_MAX_SIDE, quality: Double = 0.88) -> (data: Data, width: Int, height: Int)? {
    let scale = min(1.0, Double(maxSide) / Double(max(image.width, image.height)))
    let w = max(32, Int(Double(image.width) * scale)), h = max(32, Int(Double(image.height) * scale))
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
    ctx.interpolationQuality = .high
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    guard let scaled = ctx.makeImage() else { return nil }
    let out = NSMutableData()
    guard let dest = CGImageDestinationCreateWithData(out as CFMutableData, "public.jpeg" as CFString, 1, nil) else { return nil }
    CGImageDestinationAddImage(dest, scaled, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    guard CGImageDestinationFinalize(dest) else { return nil }
    return (out as Data, w, h)
}

/// Writes the encoded still 0600 into the exchange directory under a random name; the launcher deletes it on read.
func writeLookFile(_ data: Data) throws -> String {
    guard !sensesExchangeDir.isEmpty else { throw ImageSourceError.unavailable("No exchange directory.") }
    let name = "look-" + (0..<9).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined() + ".jpg"
    let path = URL(fileURLWithPath: sensesExchangeDir).appendingPathComponent(name).path
    guard FileManager.default.createFile(atPath: path, contents: data, attributes: [.posixPermissions: 0o600]) else {
        throw ImageSourceError.unavailable("The capture could not be handed to LocAI.")
    }
    return name
}

// ── registry and module ──────────────────────────────────────────────────────────────────────────
let IMAGE_SOURCES: [ImageSource] = [DropSource(), ScreenSource(), CameraSource()]
func imageSource(_ id: String) -> ImageSource? { IMAGE_SOURCES.first { $0.id == id } }

final class ImageSourceModule: BrokerModule {
    let id = "imageSource"
    let version = "1"
    func manifest() -> [String: Any] {
        ["id": id, "version": version, "contract": "image-source/1", "operations": ["list", "targets", "cameras", "look"],
         "readiness": "ready", "readinessReason": "",
         "permission": ["screen": screenPermission(), "camera": cameraPermission()],
         "taiCameraUse": TAI_CAMERA_USE, "osGating": ["minimum": "26.0"],
         "sources": IMAGE_SOURCES.map { s in let r = s.readiness(); return ["id": s.id, "kind": s.kind, "consent": s.consent, "readiness": r.state, "detail": r.detail] }]
    }
    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "list":
            call.finish(["sources": IMAGE_SOURCES.map { s in let r = s.readiness(); return ["id": s.id, "kind": s.kind, "consent": s.consent, "readiness": r.state, "detail": r.detail] }, "taiCameraUse": TAI_CAMERA_USE])
        case "targets":
            Task { @MainActor in
                do { call.finish(["targets": try await screenTargets(), "permission": screenPermission()]) }
                catch { call.fail("screen-unavailable", "Screen sources are unavailable: \(error)", .unavailable) }
            }
        case "cameras":
            call.finish(["cameras": cameraDevices().map { ["id": $0.uniqueID, "label": cameraKind($0) == "desk-view" ? "Desk View (iPhone)" : $0.localizedName, "kind": cameraKind($0)] }, "permission": cameraPermission(), "taiCameraUse": TAI_CAMERA_USE])
        case "look":
            let sourceId = call.args["source"] as? String ?? ""
            guard sourceId == "camera" || sourceId == "screen" else {
                call.fail("invalid", "A look comes from the camera or a screen capture.", .invalid); return
            }
            Task { @MainActor in
                let started = Date()
                do {
                    guard let source = imageSource(sourceId) else { call.fail("unknown-source", "No image source \(sourceId).", .invalid); return }
                    let still = try await source.still(call.args)   // the camera session has stopped when this returns
                    let captureMs = Int(Date().timeIntervalSince(started) * 1000)
                    guard let jpeg = encodeLookJPEG(still) else { call.fail("encode", "The capture could not be prepared.", .error); return }
                    let blank = imageBlankness(still)
                    let handle = try writeLookFile(jpeg.data)
                    var out: [String: Any] = ["handle": handle, "source": sourceId, "width": jpeg.width, "height": jpeg.height,
                                              "bytes": jpeg.data.count, "captureMs": captureMs, "kept": false]
                    if sourceId == "camera" { out["cameraStopped"] = true }
                    for (k, v) in blank { out[k] = v }
                    // v6.8.5.3 Gate E corrective: scalars only — where the non-black content sits (per mille of the frame)
                    // and, for a screen, the selected content's point size, pixel scale and the buffer actually produced.
                    var geometry: [String: Any] = (source as? ScreenSource)?.lastGeometry ?? [:]
                    (source as? ScreenSource)?.lastGeometry = nil
                    for (k, v) in imageContentBounds(still) { geometry[k] = v }
                    geometry["encodedWidth"] = jpeg.width; geometry["encodedHeight"] = jpeg.height
                    out["geometry"] = geometry
                    call.finish(out, receiptExtra: ["source": sourceId, "bytes": jpeg.data.count])
                } catch ImageSourceError.refused(let why) { call.fail("refused", why, .refused)
                } catch ImageSourceError.unavailable(let why) { call.fail("unavailable", why, .unavailable)
                } catch ImageSourceError.invalid(let why) { call.fail("invalid", why, .invalid)
                } catch { call.fail("look-error", "The capture failed: \(error)", .error) }
            }
        default: call.fail("unknown-op", "imageSource has no operation \(call.op).", .invalid)
        }
    }
    func shutdown() {}
}
