#if canImport(Metal)
import CoreGraphics
import Foundation
import ImageIO
import Metal
import Testing
@testable import TIAKit

/// Her body, really drawn: the app's own shaders (BodyShaders.swift) on this Mac's graphics, off the screen. With TIA_PICTURES the frames are kept to look at.
@Suite struct BodyTests {
  private static let size = (w: 440, h: 956), scale = 2
  private let d: any MTLDevice, q: any MTLCommandQueue, sky: any MTLRenderPipelineState, line: any MTLRenderPipelineState, point: any MTLRenderPipelineState, trace: any MTLRenderPipelineState, copy: any MTLRenderPipelineState
  init() throws {
    let at = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "../../../TIA/Look/BodyShaders.swift"), parts = try String(contentsOf: at, encoding: .utf8).components(separatedBy: "\"\"\""); try #require(parts.count == 5)
    let dev = try #require(MTLCreateSystemDefaultDevice(), "This Mac has no graphics to try her on."); d = dev; q = try #require(dev.makeCommandQueue())
    let body = try dev.makeLibrary(source: parts[1], options: nil), hole = try dev.makeLibrary(source: parts[3], options: nil)
    func one(_ l: any MTLLibrary, _ v: String, _ f: String, adds: Bool) throws -> any MTLRenderPipelineState {
      let p = MTLRenderPipelineDescriptor(); p.vertexFunction = l.makeFunction(name: v); p.fragmentFunction = l.makeFunction(name: f); let c = p.colorAttachments[0]!; c.pixelFormat = .bgra8Unorm
      if adds { c.isBlendingEnabled = true; c.sourceRGBBlendFactor = .one; c.destinationRGBBlendFactor = .one; c.sourceAlphaBlendFactor = .zero; c.destinationAlphaBlendFactor = .one }; return try dev.makeRenderPipelineState(descriptor: p)
    }
    sky = try one(body, "sky_v", "sky_f", adds: false); line = try one(body, "line_v", "line_f", adds: true); point = try one(body, "point_v", "point_f", adds: true); trace = try one(hole, "hole_v", "hole_f", adds: false); copy = try one(hole, "hole_v", "copy_f", adds: true)
  }
  /// As the app's Painter does it (BodyView.swift). Gives the colour at a point of the screen.
  private func shot(_ b: BodyEngine, _ name: String) throws -> (Float, Float) -> SIMD3<Float> {
    let W = Self.size.w * Self.scale, H = Self.size.h * Self.scale
    func texture(_ w: Int, _ h: Int) throws -> any MTLTexture { let t = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: w, height: h, mipmapped: false); t.usage = [.renderTarget, .shaderRead]; return try #require(d.makeTexture(descriptor: t)) }
    func pass(_ t: any MTLTexture) -> MTLRenderPassDescriptor { let p = MTLRenderPassDescriptor(); p.colorAttachments[0].texture = t; p.colorAttachments[0].loadAction = .clear; p.colorAttachments[0].storeAction = .store; return p }
    let out = try texture(W, H), small = try texture(W * 2 / 5, H * 2 / 5), c = try #require(q.makeCommandBuffer())
    if var h = b.hole { let e = try #require(c.makeRenderCommandEncoder(descriptor: pass(small))); var s = Float(Self.size.w) / Float(W * 2 / 5); e.setRenderPipelineState(trace); e.setFragmentBytes(&h, length: MemoryLayout<BodyHole>.stride, index: 0); e.setFragmentBytes(&s, length: 4, index: 1); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4); e.endEncoding() }
    let e = try #require(c.makeRenderCommandEncoder(descriptor: pass(out))); var s = b.sky, dpr = Float(Self.scale), k = SIMD4<Float>(Float(Self.size.w), Float(Self.size.h), b.lineWidth, 0)
    e.setRenderPipelineState(sky); e.setFragmentBytes(&s, length: MemoryLayout<BodySky>.stride, index: 0); e.setFragmentBytes(&dpr, length: 4, index: 1); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
    if let h = b.hole { var g = h.place.w; e.setRenderPipelineState(copy); e.setFragmentTexture(small, index: 0); e.setFragmentBytes(&g, length: 4, index: 0); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4) }
    if !b.lines.isEmpty { let l = try #require(d.makeBuffer(bytes: b.lines, length: b.lines.count * MemoryLayout<BodyLine>.stride)); e.setRenderPipelineState(line); e.setVertexBuffer(l, offset: 0, index: 0); e.setVertexBytes(&k, length: 16, index: 1); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: b.lines.count) }
    if !b.points.isEmpty { let p = try #require(d.makeBuffer(bytes: b.points, length: b.points.count * MemoryLayout<BodyPoint>.stride)); e.setRenderPipelineState(point); e.setVertexBuffer(p, offset: 0, index: 0); e.setVertexBytes(&k, length: 16, index: 1); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: b.points.count) }
    e.endEncoding(); let read = try #require(d.makeBuffer(length: W * H * 4, options: .storageModeShared)), g = try #require(c.makeBlitCommandEncoder())
    g.copy(from: out, sourceSlice: 0, sourceLevel: 0, sourceOrigin: .init(x: 0, y: 0, z: 0), sourceSize: .init(width: W, height: H, depth: 1), to: read, destinationOffset: 0, destinationBytesPerRow: W * 4, destinationBytesPerImage: W * H * 4); g.endEncoding()
    c.commit(); c.waitUntilCompleted(); #expect(c.status == .completed, "\(String(describing: c.error))")
    let px = [UInt8](UnsafeRawBufferPointer(start: read.contents(), count: W * H * 4))
    if let dir = ProcessInfo.processInfo.environment["TIA_PICTURES"], let p = CGDataProvider(data: Data(px) as CFData), let i = CGImage(width: W, height: H, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: W * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue), provider: p, decode: nil, shouldInterpolate: false, intent: .defaultIntent),
      let f = CGImageDestinationCreateWithURL(URL(filePath: dir).appending(path: "body-\(name).png") as CFURL, "public.png" as CFString, 1, nil) { CGImageDestinationAddImage(f, i, nil); CGImageDestinationFinalize(f) }
    return { x, y in let i = (min(H - 1, max(0, Int(y) * Self.scale)) * W + min(W - 1, max(0, Int(x) * Self.scale))) * 4; return SIMD3(Float(px[i + 2]), Float(px[i + 1]), Float(px[i])) / 255 }
  }
  private func bright(_ c: SIMD3<Float>) -> Float { c.sum() / 3 }

  @Test(arguments: [(Altitude.now, false), (.now, true), (.talk, false), (.pair, false), (.world, true)]) func stands(_ a: Altitude, day: Bool) throws {
    let b = BodyEngine(); b.resize(Float(Self.size.w), Float(Self.size.h)); b.set(day: day); b.sit(a); b.wear(a == .talk ? .listening : .rest); for _ in 0..<120 { b.step(1 / 60) }
    let at = b.place, see = try shot(b, "\(a)-\(day ? "day" : "night")"); #expect(b.lines.count > 300 && b.points.count > 240)
    func ring(_ k: Float) -> Float { (0..<48).map { i in let u = Float(i) / 48 * 6.283; let x = at.x + cos(u) * at.z * k, y = at.y + sin(u) * at.z * k; return x < 1 || y < 1 || x > 438 || y > 954 ? nil : bright(see(x, y)) }.compactMap { $0 }.reduce(0, max) }
    #expect(ring(1) > (day ? 0.3 : 0.45), "her ring is there"); let corner = bright(see(4, 60)); #expect(day ? corner > 0.85 : corner < 0.2, "the sky is \(corner)")
  }
  /// A few moments of First Light, from the dark to where she stands.
  @Test func film() throws {
    let b = BodyEngine(); b.resize(Float(Self.size.w), Float(Self.size.h)); b.set(day: false); b.sit(.now); b.wear(.rest); let p = FilmPlayer(body: b, sound: nil, asked: false, home: { .ready }, onView: { _ in }, onEnd: {}); b.film = p
    var at = 0.0; for (n, until) in [("a", 1.0), ("b", 2.4), ("c", 3.6), ("d", 5.6), ("e", 8.0), ("f", 10.6)] { while at < until { b.step(1 / 60); at += 1 / 60 }; let see = try shot(b, "film-\(n)"); #expect((0..<400).contains { i in bright(see(Float(i % 20) * 22 + 5, Float(i / 20) * 47 + 5)) > 0.02 }, "something is seen at \(until)") }
  }
}
#endif
