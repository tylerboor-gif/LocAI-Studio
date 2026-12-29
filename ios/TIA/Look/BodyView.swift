import MetalKit
import SwiftUI
import TIAKit

/// She stands behind every screen, once: the screens come and go in front of her.
struct BodyView: UIViewRepresentable {
  let engine: BodyEngine; var day: Bool, reduced: Bool, covered: Bool
  func makeCoordinator() -> Painter { Painter(engine) }
  func makeUIView(context: Context) -> MTKView {
    let v = MTKView(); v.device = context.coordinator.device; v.colorPixelFormat = .bgra8Unorm; v.framebufferOnly = true; v.isUserInteractionEnabled = false; v.isAccessibilityElement = false
    v.backgroundColor = UIColor(red: 0.02, green: 0.027, blue: 0.059, alpha: 1); v.preferredFramesPerSecond = 60; v.delegate = context.coordinator; return v
  }
  func updateUIView(_ v: MTKView, context: Context) {
    engine.set(day: day); engine.reduced = reduced; v.isPaused = covered; v.backgroundColor = day ? UIColor(red: 0.973, green: 0.976, blue: 0.984, alpha: 1) : UIColor(red: 0.02, green: 0.027, blue: 0.059, alpha: 1)
  }

  @MainActor final class Painter: NSObject, MTKViewDelegate {
    let device = MTLCreateSystemDefaultDevice(); private let engine: BodyEngine, queue: MTLCommandQueue?
    private var sky: MTLRenderPipelineState?, line: MTLRenderPipelineState?, point: MTLRenderPipelineState?, trace: MTLRenderPipelineState?, copy: MTLRenderPipelineState?, small: MTLTexture?, building = true
    private var buffers: [(MTLBuffer, MTLBuffer)] = [], at = 0, last = 0.0; private let free = DispatchSemaphore(value: 3)
    static let mostLines = 4096, mostPoints = 1024
    init(_ e: BodyEngine) {
      engine = e; queue = device?.makeCommandQueue(); super.init()
      guard let d = device else { return }
      for _ in 0..<3 { if let l = d.makeBuffer(length: Self.mostLines * MemoryLayout<BodyLine>.stride), let p = d.makeBuffer(length: Self.mostPoints * MemoryLayout<BodyPoint>.stride) { buffers.append((l, p)) } }
      Task { [weak self] in
        let built = await Self.build(d); guard let self else { return }; self.building = false; guard let built else { return }; (self.sky, self.line, self.point) = (built.0, built.1, built.2)
      }
    }
    nonisolated private static func buildHole(_ d: MTLDevice) async -> (MTLRenderPipelineState, MTLRenderPipelineState)? {
      do {
        let lib = try await d.makeLibrary(source: holeShaders, options: nil), p = MTLRenderPipelineDescriptor(); p.vertexFunction = lib.makeFunction(name: "hole_v"); p.fragmentFunction = lib.makeFunction(name: "hole_f"); let c = p.colorAttachments[0]!; c.pixelFormat = .bgra8Unorm
        let trace = try await d.makeRenderPipelineState(descriptor: p); p.fragmentFunction = lib.makeFunction(name: "copy_f"); c.isBlendingEnabled = true; c.sourceRGBBlendFactor = .one; c.destinationRGBBlendFactor = .one; c.sourceAlphaBlendFactor = .zero; c.destinationAlphaBlendFactor = .one
        return (trace, try await d.makeRenderPipelineState(descriptor: p))
      } catch { Opened.tell("the black hole was not built: \(error)"); return nil }
    }
    /// The hole, at two fifths of the screen's own size: it is all glow, and the tracing is what costs.
    private func drawHole(_ h: BodyHole, _ v: MTKView, _ c: MTLCommandBuffer) -> Bool {
      guard let trace, let d = device else { return false }; let w = max(2, Int(v.drawableSize.width * 0.4)), t = max(2, Int(v.drawableSize.height * 0.4))
      if small?.width != w || small?.height != t { let m = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: w, height: t, mipmapped: false); m.usage = [.renderTarget, .shaderRead]; m.storageMode = .private; small = d.makeTexture(descriptor: m) }
      let pass = MTLRenderPassDescriptor(); pass.colorAttachments[0].texture = small; pass.colorAttachments[0].loadAction = .dontCare; pass.colorAttachments[0].storeAction = .store; guard small != nil, let e = c.makeRenderCommandEncoder(descriptor: pass) else { return false }
      var h = h, size = Float(v.bounds.width) / Float(w); e.setRenderPipelineState(trace); e.setFragmentBytes(&h, length: MemoryLayout<BodyHole>.stride, index: 0); e.setFragmentBytes(&size, length: 4, index: 1); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4); e.endEncoding(); return true
    }
    private var askedHole = false
    /// Played again later: the hole is built then, if it was not needed when the app opened.
    private func wantHole() { guard !askedHole, !building, trace == nil, let d = device else { return }; askedHole = true; Task { [weak self] in if let b = await Self.buildHole(d) { self?.trace = b.0; self?.copy = b.1 } } }
    nonisolated private static func build(_ d: MTLDevice) async -> (MTLRenderPipelineState, MTLRenderPipelineState, MTLRenderPipelineState)? {
      do {
        let lib = try await d.makeLibrary(source: bodyShaders, options: nil)
        func one(_ n: String, adds: Bool) throws -> MTLRenderPipelineState {
          let p = MTLRenderPipelineDescriptor(); p.vertexFunction = lib.makeFunction(name: n + "_v"); p.fragmentFunction = lib.makeFunction(name: n + "_f"); let c = p.colorAttachments[0]!; c.pixelFormat = .bgra8Unorm
          if adds { c.isBlendingEnabled = true; c.sourceRGBBlendFactor = .one; c.destinationRGBBlendFactor = .one; c.sourceAlphaBlendFactor = .zero; c.destinationAlphaBlendFactor = .one }
          return try d.makeRenderPipelineState(descriptor: p)
        }
        return (try one("sky", adds: false), try one("line", adds: true), try one("point", adds: true))
      } catch { Opened.tell("her body was not built: \(error)"); return nil }
    }
    func mtkView(_ v: MTKView, drawableSizeWillChange s: CGSize) {}
    func draw(in v: MTKView) {
      let now = CACurrentMediaTime(), dt = last == 0 ? 1.0 / 60 : min(0.1, now - last), w = Float(v.bounds.width), h = Float(v.bounds.height); guard w > 1, buffers.count == 3 else { return }
      last = now; if engine.size != [w, h] { engine.resize(w, h) }
      if engine.film != nil { if building { return }; wantHole() } else if small != nil { small = nil }   // the film does not begin before it can be seen
      engine.step(Float(dt))
      // At rest she moves slowly: half the frames, half the battery.
      let want = engine.reduced ? 10 : engine.resting ? 30 : 60; if v.preferredFramesPerSecond != want { v.preferredFramesPerSecond = want }
      guard let sky, let line, let point, free.wait(timeout: .now()) == .success else { return }
      guard let pass = v.currentRenderPassDescriptor, let screen = v.currentDrawable, let c = queue?.makeCommandBuffer() else { free.signal(); return }
      let hole = engine.hole, traced = hole.map { drawHole($0, v, c) } ?? false; guard let e = c.makeRenderCommandEncoder(descriptor: pass) else { free.signal(); return }
      at = (at + 1) % 3; let (lb, pb) = buffers[at], ln = min(engine.lines.count, Self.mostLines), pn = min(engine.points.count, Self.mostPoints)
      engine.lines.withUnsafeBytes { if let b = $0.baseAddress { lb.contents().copyMemory(from: b, byteCount: ln * MemoryLayout<BodyLine>.stride) } }; engine.points.withUnsafeBytes { if let b = $0.baseAddress { pb.contents().copyMemory(from: b, byteCount: pn * MemoryLayout<BodyPoint>.stride) } }
      var s = engine.sky, dpr = Float(v.drawableSize.width) / w, k = SIMD4<Float>(w, h, engine.lineWidth, 0)
      e.setRenderPipelineState(sky); e.setFragmentBytes(&s, length: MemoryLayout<BodySky>.stride, index: 0); e.setFragmentBytes(&dpr, length: 4, index: 1); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
      if traced, let hole, let copy { var gain = hole.place.w; e.setRenderPipelineState(copy); e.setFragmentTexture(small, index: 0); e.setFragmentBytes(&gain, length: 4, index: 0); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4) }
      if ln > 0 { e.setRenderPipelineState(line); e.setVertexBuffer(lb, offset: 0, index: 0); e.setVertexBytes(&k, length: 16, index: 1); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: ln) }
      if pn > 0 { e.setRenderPipelineState(point); e.setVertexBuffer(pb, offset: 0, index: 0); e.setVertexBytes(&k, length: 16, index: 1); e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: pn) }
      e.endEncoding(); let free = free; c.addCompletedHandler { b in if let e = b.error { Opened.tell("a frame failed: \(e)") }; free.signal() }; Opened.mark("body on \(device?.name ?? "")"); c.present(screen); c.commit()
    }
  }
}
