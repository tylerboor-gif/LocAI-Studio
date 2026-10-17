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
func recognizeTextLines(_ image: CGImage, fast: Bool) throws -> [(text: String, confidence: Float)] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = fast ? .fast : .accurate
    request.usesLanguageCorrection = !fast
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    return (request.results ?? []).compactMap { obs in obs.topCandidates(1).first.map { ($0.string, $0.confidence) } }
}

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
                let lines = try recognizeTextLines(image, fast: fast)
                let text = lines.map { $0.text }.joined(separator: "\n")
                call.finish(["lines": lines.map { ["text": $0.text, "confidence": Double($0.confidence)] }, "text": String(text.prefix(20000)),
                             "source": sourceId, "width": image.width, "height": image.height, "captureMs": captureMs,
                             "recognizeMs": Int(Date().timeIntervalSince(started) * 1000) - captureMs, "kept": false],
                            receiptExtra: ["lineCount": lines.count, "source": sourceId])
            } catch ImageSourceError.refused(let why) { call.fail("refused", why, .refused)
            } catch ImageSourceError.unavailable(let why) { call.fail("unavailable", why, .unavailable)
            } catch ImageSourceError.invalid(let why) { call.fail("invalid", why, .invalid)
            } catch { call.fail("vision-error", "Text recognition failed: \(error)", .error) }
        }
    }
    func shutdown() {}
}
