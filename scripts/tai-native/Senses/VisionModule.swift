// LocAI v6.8.5 M6 — module "vision" in LocAI Senses.app: text recognition (Vision).
//
// Vision consumes only the image-source layer (ImageSources.swift): it asks a source for one still, recognises text in
// memory and returns lines with their confidence. It never knows where the pixels came from and never writes them.
// A fixture image ("fixture") lets the smoke run on any Mac without the owner's content.

import CoreGraphics
import CoreText
import Foundation
import Vision

/// VERIFY (SDK 26.5): VNRecognizeTextRequest / VNImageRequestHandler (available since macOS 10.15; the newer
/// RecognizeTextRequest is not needed for this).
/// v6.8.5 Gate C: Vision's default minimumTextHeight is 1/32 of the image height, so on a whole-display capture
/// ordinary interface text (about 1/100 of the height) is skipped: loop C read 0 lines from a screen capture. Screen
/// captures pass a much smaller floor.
func recognizeTextLines(_ image: CGImage, fast: Bool, minimumTextHeight: Float? = nil) throws -> [(text: String, confidence: Float)] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = fast ? .fast : .accurate
    request.usesLanguageCorrection = !fast
    if let m = minimumTextHeight { request.minimumTextHeight = m }
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    return (request.results ?? []).compactMap { obs in obs.topCandidates(1).first.map { ($0.string, $0.confidence) } }
}

/// Two scalars describing how blank an image is (mean grey level and spread, 0–255, of a 64×36 grey thumbnail). No
/// pixels or text leave this function. A spread near 0 means a uniform image (for example a capture taken before
/// macOS let LocAI Senses see other apps' windows).
func imageBlankness(_ image: CGImage) -> [String: Int] {
    let w = 64, h = 36
    var px = [UInt8](repeating: 0, count: w * h)
    let drawn: Bool = px.withUnsafeMutableBytes { buf in
        guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
        ctx.interpolationQuality = .medium
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        return true
    }
    guard drawn else { return [:] }
    let n = Double(px.count), mean = px.reduce(0.0) { $0 + Double($1) } / n
    let spread = (px.reduce(0.0) { $0 + (Double($1) - mean) * (Double($1) - mean) } / n).squareRoot()
    return ["meanLuminance": Int(mean.rounded()), "luminanceSpread": Int(spread.rounded())]
}
let SCREEN_MINIMUM_TEXT_HEIGHT: Float = 1.0 / 240.0   // about 9 px on a 2160 px tall capture

/// A small, deterministic test image drawn in memory: dark text on white.
func visionFixtureImage() -> CGImage? {
    let w = 640, h = 160
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    let text = "LOCAI VISION SMOKE" as CFString
    let font = CTFontCreateWithName("Helvetica-Bold" as CFString, 56, nil)
    let attrs = [kCTFontAttributeName: font, kCTForegroundColorAttributeName: CGColor(red: 0, green: 0, blue: 0, alpha: 1)] as CFDictionary
    let line = CTLineCreateWithAttributedString(CFAttributedStringCreate(nil, text, attrs))
    ctx.textPosition = CGPoint(x: 24, y: 56)
    CTLineDraw(line, ctx)
    return ctx.makeImage()
}

final class VisionModule: BrokerModule {
    let id = "vision"
    let version = "1"
    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["recognizeText"], "readiness": "ready", "readinessReason": "",
         "permission": "not-required", "consumes": "image-source/1", "osGating": ["minimum": "26.0"]]
    }
    func invoke(_ call: BrokerCall) {
        guard call.op == "recognizeText" else { call.fail("unknown-op", "vision has no operation \(call.op).", .invalid); return }
        let sourceId = call.args["source"] as? String ?? ""
        let fast = (call.args["fast"] as? Bool) == true
        Task { @MainActor in
            let started = Date()
            do {
                let image: CGImage
                if sourceId == "fixture" {
                    guard let f = visionFixtureImage() else { call.fail("fixture", "The fixture image could not be drawn.", .error); return }
                    image = f
                } else {
                    guard let source = imageSource(sourceId) else { call.fail("unknown-source", "No image source \(sourceId).", .invalid); return }
                    image = try await source.still(call.args)
                }
                let captureMs = Int(Date().timeIntervalSince(started) * 1000)
                let minHeight: Float? = sourceId == "screen" ? SCREEN_MINIMUM_TEXT_HEIGHT : nil
                let lines = try recognizeTextLines(image, fast: fast && sourceId != "screen", minimumTextHeight: minHeight)
                let text = lines.map { $0.text }.joined(separator: "\n")
                var out: [String: Any] = ["lines": lines.map { ["text": $0.text, "confidence": Double($0.confidence)] }, "text": String(text.prefix(20000)),
                             "source": sourceId, "width": image.width, "height": image.height, "captureMs": captureMs,
                             "recognizeMs": Int(Date().timeIntervalSince(started) * 1000) - captureMs, "kept": false]
                if let m = minHeight { out["minimumTextHeight"] = Double(m) }
                if sourceId == "screen" { for (k, v) in imageBlankness(image) { out[k] = v } }
                call.finish(out,
                            receiptExtra: ["lineCount": lines.count, "source": sourceId])
            } catch ImageSourceError.refused(let why) { call.fail("refused", why, .refused)
            } catch ImageSourceError.unavailable(let why) { call.fail("unavailable", why, .unavailable)
            } catch ImageSourceError.invalid(let why) { call.fail("invalid", why, .invalid)
            } catch { call.fail("vision-error", "Text recognition failed: \(error)", .error) }
        }
    }
    func shutdown() {}
}
