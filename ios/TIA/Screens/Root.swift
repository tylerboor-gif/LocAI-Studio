import SwiftUI
import TIAKit

/// One sky with her in it, one screen in front, and a dock with four places.
struct Root: View {
  @Environment(App.self) private var app; @Environment(\.colorScheme) private var scheme; @Environment(\.accessibilityReduceMotion) private var reduced
  var body: some View {
    @Bindable var app = app
    ZStack {
      BodyView(engine: app.body, day: scheme == .light, reduced: reduced, covered: false).ignoresSafeArea().accessibilityHidden(true)
      if app.paired == nil { PairScreen().transition(.opacity) } else {
        let hidden = app.film.view.map { !$0.landing } ?? false
        Group { switch app.place { case .tia: TIAScreen(); case .today: Today(); case .make: Make(); case .library: Library() } }.transition(.opacity)
          .safeAreaInset(edge: .bottom, spacing: 0) { if !app.typing, !(app.place == .tia && app.face == .talk) { Dock().padding(.bottom, 4) } }
          .opacity(hidden ? 0 : 1).allowsHitTesting(!hidden).accessibilityHidden(hidden)
        FirstLightOverlay(show: app.film)
      }
      if let t = app.toast { VStack { Text(t).font(.subheadline).foregroundStyle(Color.ink).padding(.horizontal, 18).padding(.vertical, 12).glassEffect(.regular, in: .rect(cornerRadius: 22)).padding(.horizontal, 20).accessibilityIdentifier("toast"); Spacer() }.padding(.top, 54).transition(.move(edge: .top).combined(with: .opacity)).onTapGesture { app.toast = nil } }
    }
    .foregroundStyle(Color.ink).tint(Color.ink)
    .animation(reduced ? nil : .snappy(duration: 0.28), value: app.place).animation(reduced ? nil : .snappy(duration: 0.28), value: app.face).animation(.snappy(duration: 0.25), value: app.toast)
    .sheet(item: $app.sheet) { s in Sheeted(s).environment(app).preferredColorScheme(look) }
    .preferredColorScheme(look)
    .onChange(of: app.toast) { _, t in if let t { AccessibilityNotification.Announcement(t).post() } }
  }
  private var look: ColorScheme? { app.sky == "night" ? .dark : app.sky == "day" ? .light : nil }
}
private struct Sheeted: View {
  let s: Sheet; init(_ s: Sheet) { self.s = s }
  var body: some View {
    switch s {
    case .approval(let id): ApprovalSheet(id: id).presentationDetents([.medium, .large])
    case .settings: SettingsSheet()
    case .camera: CameraSheet()
    case .source: CameraSheet(forMake: true)
    case .review(let id): ReviewSheet(id: id)
    case .page(let r): SealedPage(card: r)
    case .file(let f): Reader(name: f.name, about: "\(f.folder) · \(ByteCountFormatter.string(fromByteCount: Int64(f.size), countStyle: .file)) · \(when(f.at))", open: ["fileId": .string(f.id)])
    case .resultFile(let r, let n): Reader(name: n, about: r.title, open: ["run": r.run(file: n)])
    case .picture(let p): PictureSheet(shot: p)
    case .addPicture: AddPicture()
    }
  }
}
struct Dock: View {
  @Environment(App.self) private var app; @Namespace private var ns
  private let look: [(Place, String, String)] = [(.tia, "TIA", "circle.circle"), (.today, "Today", "checklist"), (.make, "Make", "sparkles"), (.library, "Library", "square.grid.2x2")]
  var body: some View {
    HStack(spacing: 2) { ForEach(look, id: \.0) { p, name, icon in
      let on = app.place == p
      Button { if on, p == .tia { app.face = .now } else { app.place = p } } label: {
        VStack(spacing: 3) { Image(systemName: icon).font(.system(size: 19, weight: .medium)); Text(name).font(.caption2.weight(.medium)) }.frame(maxWidth: .infinity, minHeight: 52).foregroundStyle(on ? Color.ink : Color.soft).contentShape(.capsule)
          .background { if on { Capsule().fill(Color.fill).matchedGeometryEffect(id: "on", in: ns) } }
          .overlay(alignment: .topTrailing) { if p == .today, app.waitingCount > 0 { Text("\(app.waitingCount)").font(.caption2.bold()).foregroundStyle(Color.black).padding(.horizontal, 6).frame(minWidth: 18, minHeight: 18).background(Color(red: 1, green: 0.75, blue: 0.29), in: .capsule).offset(x: -18, y: 4) } }
      }.buttonStyle(.plain).accessibilityIdentifier("dock-\(p.rawValue)").accessibilityLabel(p == .today && app.waitingCount > 0 ? "Today, \(app.waitingCount) waiting" : name).accessibilityAddTraits(on ? .isSelected : [])
    } }.padding(5).glassEffect(.regular, in: .capsule).padding(.horizontal, 22).dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }
}
/// The line to home, in two words. A tap opens the settings.
struct LinePill: View {
  @Environment(App.self) private var app
  var body: some View { Button { app.sheet = .settings } label: { HStack(spacing: 7) { Circle().fill(app.line.tone == .ok ? Color.good : app.line.tone == .wait ? Color.warn : Color.bad).frame(width: 8, height: 8); Text(app.line.pill) }.pill() }.buttonStyle(.plain).accessibilityIdentifier("line").accessibilityLabel("\(app.line.pill). Settings").accessibilityValue(app.line.pill) }
}
struct Title: View { let t: String; init(_ t: String) { self.t = t }; var body: some View { HStack { Text(t).font(.system(.largeTitle).bold()).accessibilityAddTraits(.isHeader); Spacer(); LinePill() }.padding(.top, 6) } }
/// Said once at the top of a screen that needs the Mac, or LocAI's own window there.
struct Shut: View {
  @Environment(App.self) private var app; var window = false
  var body: some View {
    if !app.ready { note(app.line.pill, app.line.why ?? "One moment. I’m finding home.") } else if window, !app.her.chrome.awake { note("LocAI’s window is not open on your Mac", "Open LocAI in Chrome there, and this goes on.") }
  }
  private func note(_ a: String, _ b: String) -> some View { HStack(alignment: .top, spacing: 12) { Image(systemName: "macbook").foregroundStyle(Color.warn); VStack(alignment: .leading, spacing: 3) { Text(a).font(.subheadline.weight(.semibold)); Text(b).font(.footnote).foregroundStyle(Color.soft) }; Spacer(minLength: 0) }.padding(14).pane(16) }
}
