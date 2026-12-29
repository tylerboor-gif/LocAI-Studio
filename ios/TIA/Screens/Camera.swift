import AVFoundation
import PhotosUI
import SwiftUI
import TIAKit
import UIKit

/// Something to show her. The shutter is the yes: what it takes goes to her at once, and is not kept here.
struct CameraSheet: View {
  /// A picture to start another from: it stays on this iPhone until he sends what he makes of it.
  var forMake = false
  @Environment(App.self) private var app; @Environment(\.openURL) private var open; @FocusState private var asking: Bool
  @State private var lens = Lens(); @State private var at = At.opening; @State private var text = ""; @State private var item: PhotosPickerItem?; @State private var chosen: ReadyPicture?; @State private var shown: UIImage?; @State private var busy = false; @State private var why: String?
  private enum At { case opening, ready, denied, none }
  var body: some View {
    VStack(spacing: 14) {
      HStack { Button { app.sheet = nil } label: { Image(systemName: "xmark").pill() }.accessibilityLabel("Close").accessibilityIdentifier("camera-close"); Spacer(); Text(forMake ? "Start from this" : "Show TIA").font(.headline); Spacer()
        Button { Task { await lens.flip() } } label: { Image(systemName: "arrow.triangle.2.circlepath.camera").pill() }.accessibilityLabel("The other camera").accessibilityIdentifier("flip").disabled(at != .ready || busy || chosen != nil).opacity(at == .ready ? 1 : 0) }.buttonStyle(.plain)
      ZStack {
        Color.fill
        if let shown { Image(uiImage: shown).resizable().scaledToFit().accessibilityLabel("The picture for TIA") } else {
          switch at {
          case .opening: ProgressView()
          case .ready: Finder(lens: lens).accessibilityLabel("What the camera sees")
          case .denied: VStack(spacing: 16) { Hers("I may not use the camera, boss."); Quiet("Allow it in Settings › Apps › TIA, or choose a photo."); Button("Open Settings") { if let u = URL(string: UIApplication.openSettingsURLString) { open(u) } }.buttonStyle(Act(quiet: true)) }.padding(24).accessibilityIdentifier("camera-denied")
          case .none: VStack(spacing: 12) { Hers("There is no camera here."); Quiet("Choose a photo instead.") }.padding(24).accessibilityIdentifier("camera-none")
          }
        }
        if busy { Color.black.opacity(0.35); ProgressView("Showing her…").tint(.white).foregroundStyle(.white) }
      }.clipShape(.rect(cornerRadius: 26)).frame(maxHeight: .infinity).onTapGesture { asking = false }
      if let why { Quiet(why, .bad).accessibilityIdentifier("camera-why") }
      if !forMake { TextField("What is this?", text: $text, axis: .vertical).lineLimit(1...3).focused($asking).padding(.horizontal, 16).padding(.vertical, 13).pane().disabled(busy).accessibilityLabel("What you ask about it").accessibilityIdentifier("camera-question") }
      if let chosen {
        Button(forMake ? "Start from this" : busy ? "Showing her…" : "Show her this") { give(chosen) }.buttonStyle(Act()).disabled(busy || !app.ready).accessibilityIdentifier("show-her")
        Button("Leave it") { self.chosen = nil; shown = nil; item = nil; why = nil }.buttonStyle(Act(quiet: true)).disabled(busy)
      } else {
        HStack {
          PhotosPicker(selection: $item, matching: .images) { Image(systemName: "photo.on.rectangle").font(.title3).frame(width: 58, height: 58).background(Color.fill, in: .circle) }.accessibilityLabel("Choose a photo").accessibilityIdentifier("camera-photos").disabled(busy)
          Spacer(); Button(action: shutter) { Circle().fill(Color.act).frame(width: 62, height: 62).padding(6).overlay(Circle().strokeBorder(Color.ink, lineWidth: 3)) }.disabled(at != .ready || busy || !app.ready).opacity(at == .ready && app.ready ? 1 : 0.35).accessibilityLabel(forMake ? "Take it" : "Take it and show her").accessibilityIdentifier("shutter")
          Spacer(); Color.clear.frame(width: 58, height: 58)
        }.buttonStyle(.plain)
        Quiet(forMake ? "It stays on this iPhone until you send what you make of it." : app.ready ? "The shutter sends it to your Mac at once, without where it was taken." : app.line.why ?? "She can look when the line to your Mac is back.", app.ready ? .faint : .warn).multilineTextAlignment(.center)
      }
    }.padding(20).presentationBackground(Color.sky).interactiveDismissDisabled(busy)
    .task { switch await lens.open() { case .ready: at = .ready; case .denied: at = .denied; case .none: at = .none } }.onDisappear { lens.close() }
    .onChange(of: item) { _, i in guard let i else { return }; Task { why = nil; guard let d = try? await i.loadTransferable(type: Data.self), let p = await Pictures.ready(d) else { why = "That is not a picture this phone can read."; item = nil; return }; shown = await Pictures.shown(p.data, longest: 1200); chosen = p } }
  }
  private func shutter() {
    guard !busy else { return }; asking = false; busy = true; why = nil
    Task {
      guard let d = await lens.take(), let p = await Pictures.ready(d) else { busy = false; why = "The camera gave no picture. Nothing was sent. Try once more."; return }
      shown = await Pictures.shown(p.data, longest: 1200); chosen = p; busy = false; give(p)
    }
  }
  private func give(_ p: ReadyPicture) {
    if forMake { app.make.take(p, small: shown); app.sheet = nil; return }
    guard !busy else { return }; guard let h = app.home, app.ready else { why = "The line to your Mac is not there now. Nothing was sent."; return }; busy = true; why = nil
    Task {
      switch await h.give(p, for: "her", text: text.trimmingCharacters(in: .whitespacesAndNewlines)) {
      case .ok: app.body.ripple(); app.place = .tia; app.face = .thread; app.sheet = nil
      case .no(_, let r): busy = false; why = r   // the picture stays, so he can show it again
      }
    }
  }
}

private struct Finder: UIViewRepresentable {
  let lens: Lens
  final class Glass: UIView { override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }; var preview: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer } }
  func makeUIView(context: Context) -> Glass { let v = Glass(); v.preview.session = lens.session; v.preview.videoGravity = .resizeAspectFill; return v }
  func updateUIView(_ v: Glass, context: Context) {}
}

/// The camera, on a queue of its own. Nothing here belongs to the main actor: AVFoundation calls back on threads of its choosing.
private final class Lens: NSObject, AVCapturePhotoCaptureDelegate, @unchecked Sendable {
  enum Opened: Sendable { case ready, denied, none }
  let session = AVCaptureSession()
  // Only `queue` touches what is below.
  private let queue = DispatchQueue(label: "tia.camera"), photo = AVCapturePhotoOutput()
  private var input: AVCaptureDeviceInput?, level: AVCaptureDevice.RotationCoordinator?, waiting: CheckedContinuation<Data?, Never>?, closed = false

  func open() async -> Opened {
    guard Self.camera(.back) != nil || Self.camera(.front) != nil else { return .none }
    guard await AVCaptureDevice.requestAccess(for: .video) else { return .denied }
    return await withCheckedContinuation { c in queue.async { [self] in
      guard !closed else { return c.resume(returning: .none) }
      session.beginConfiguration(); session.sessionPreset = .photo
      if photo.connection(with: .video) == nil, session.canAddOutput(photo) { session.addOutput(photo) }
      let ok = use(.back) || use(.front); session.commitConfiguration(); if ok { session.startRunning() }
      c.resume(returning: ok ? .ready : .none)
    } }
  }
  private static func camera(_ p: AVCaptureDevice.Position) -> AVCaptureDevice? { AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: p) }
  private func use(_ p: AVCaptureDevice.Position) -> Bool {
    guard let d = Self.camera(p), let new = try? AVCaptureDeviceInput(device: d) else { return false }; let old = input
    if let old { session.removeInput(old) }
    guard session.canAddInput(new) else { if let old, session.canAddInput(old) { session.addInput(old) }; return false }
    session.addInput(new); input = new; level = AVCaptureDevice.RotationCoordinator(device: d, previewLayer: nil); return true
  }
  func flip() async { await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in queue.async { [self] in session.beginConfiguration(); _ = use(input?.device.position == .back ? .front : .back); session.commitConfiguration(); c.resume() } } }
  /// One picture, or nil when none came.
  func take() async -> Data? {
    await withCheckedContinuation { c in queue.async { [self] in
      guard waiting == nil, session.isRunning, let line = photo.connection(with: .video), line.isActive else { return c.resume(returning: nil) }
      if let a = level?.videoRotationAngleForHorizonLevelCapture, line.isVideoRotationAngleSupported(a) { line.videoRotationAngle = a }
      waiting = c; photo.capturePhoto(with: AVCapturePhotoSettings(), delegate: self)
    } }
  }
  func close() { queue.async { [self] in closed = true; if session.isRunning { session.stopRunning() }; done(nil) } }
  /// Whoever waits is answered once.
  private func done(_ d: Data?) { let c = waiting; waiting = nil; c?.resume(returning: d) }
  func photoOutput(_ o: AVCapturePhotoOutput, didFinishProcessingPhoto p: AVCapturePhoto, error: (any Error)?) { let d = error == nil ? p.fileDataRepresentation() : nil; queue.async { [self] in done(d) } }
  func photoOutput(_ o: AVCapturePhotoOutput, didFinishCaptureFor s: AVCaptureResolvedPhotoSettings, error: (any Error)?) { queue.async { [self] in done(nil) } }   // after the picture, if there was one
}
