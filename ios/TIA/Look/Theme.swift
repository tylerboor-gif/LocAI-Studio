import SwiftUI
import TIAKit
import UIKit

private func two(_ day: (UInt32, Double), _ night: (UInt32, Double)) -> Color {
  Color(UIColor { t in let (c, a) = t.userInterfaceStyle == .light ? day : night; return UIColor(red: CGFloat(c >> 16 & 255) / 255, green: CGFloat(c >> 8 & 255) / 255, blue: CGFloat(c & 255) / 255, alpha: a) })
}
/// LocAI's own colours on the phone (src/pocket/pocket.css): night sky by default, and a day.
extension Color {
  static let sky = two((0xf8f9fb, 1), (0x05070f, 1)), ink = two((0x0b0f1c, 1), (0xf4f6fc, 1)), soft = two((0x141c38, 0.80), (0xdee6ff, 0.78)), faint = two((0x182242, 0.72), (0xd0dafa, 0.66))
  static let hair = two((0x182450, 0.16), (0xbeceff, 0.16)), fill = two((0x28408c, 0.09), (0x96acf0, 0.15)), pane = two((0xffffff, 0.92), (0x0c1020, 0.86)), act = two((0x0b0f1c, 1), (0xffffff, 1)), actInk = two((0xffffff, 1), (0x070a14, 1))
  static let warn = two((0x7d4a00, 1), (0xffc04a, 1)), bad = two((0xa8181f, 1), (0xff8d86, 1)), good = two((0x0f6a3a, 1), (0x7fe0a6, 1))
  static func hue(_ provider: String) -> Color {
    let c: (Double, Double, Double) = switch provider { case "xai": (0.72, 0.75, 1); case "openai": (0.18, 0.83, 0.73); case "gemini": (0.36, 0.62, 1); case "anthropic": (0.95, 0.55, 0.36); case "deepseek": (0.42, 0.52, 1); case "kimi": (0.75, 0.55, 1); case "zai": (0.5, 0.56, 1); case "alibaba": (1, 0.5, 0.12); default: (0.6, 0.72, 1) }
    return Color(red: c.0, green: c.1, blue: c.2)
  }
}
/// Her own words are in New York; the app's are in San Francisco.
struct Hers: View { let text: String; var size: Font.TextStyle = .title2; init(_ t: String, _ s: Font.TextStyle = .title2) { text = t; size = s }; var body: some View { Text(text).font(.system(size, design: .serif)).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true) } }

extension View {
  func pane(_ r: CGFloat = 20) -> some View { background(Color.pane, in: .rect(cornerRadius: r)).overlay(RoundedRectangle(cornerRadius: r).strokeBorder(Color.hair, lineWidth: 0.5)) }
  func pill(_ on: Bool = false) -> some View { font(.subheadline.weight(.medium)).lineLimit(1).padding(.horizontal, 14).frame(minHeight: 40).foregroundStyle(on ? Color.actInk : Color.ink).background(on ? AnyShapeStyle(Color.act) : AnyShapeStyle(Color.fill), in: .capsule).contentShape(.capsule) }
}
struct Act: ButtonStyle {
  var quiet = false; @Environment(\.isEnabled) private var on
  func makeBody(configuration c: Configuration) -> some View { c.label.font(.headline).frame(maxWidth: .infinity, minHeight: 52).foregroundStyle(quiet ? Color.ink : Color.actInk).background(quiet ? AnyShapeStyle(Color.fill) : AnyShapeStyle(Color.act), in: .capsule).opacity(on ? (c.isPressed ? 0.7 : 1) : 0.4) }
}
struct Head: View { let t: String; init(_ t: String) { self.t = t }; var body: some View { Text(t).font(.footnote.weight(.semibold)).foregroundStyle(Color.faint).accessibilityAddTraits(.isHeader).padding(.top, 18).padding(.bottom, 2) } }
struct Quiet: View { let t: String; var tone = Color.faint; init(_ t: String, _ c: Color = .faint) { self.t = t; tone = c }; var body: some View { Text(t).font(.footnote).foregroundStyle(tone).fixedSize(horizontal: false, vertical: true) } }
/// One thing in a list.
struct Row<End: View>: View {
  let icon: String, title: String; var sub: String?, tone = Color.soft, tap: (() -> Void)?; @ViewBuilder var end: End
  init(_ icon: String, _ title: String, _ sub: String? = nil, tone: Color = .soft, tap: (() -> Void)? = nil, @ViewBuilder end: () -> End = { EmptyView() }) { self.icon = icon; self.title = title; self.sub = sub; self.tone = tone; self.tap = tap; self.end = end() }
  private var inside: some View {
    HStack(spacing: 14) {
      Image(systemName: icon).font(.system(size: 18)).foregroundStyle(tone).frame(width: 26).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) { Text(title).font(.body).foregroundStyle(Color.ink).lineLimit(3); if let sub, !sub.isEmpty { Text(sub).font(.footnote).foregroundStyle(Color.faint).lineLimit(2) } }.multilineTextAlignment(.leading)
      Spacer(minLength: 4); end
      if tap != nil { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.faint).accessibilityHidden(true) }
    }.padding(.vertical, 11).contentShape(.rect).overlay(alignment: .bottom) { Rectangle().fill(Color.hair).frame(height: 0.5) }
  }
  var body: some View { if let tap { Button(action: tap) { inside }.buttonStyle(.plain) } else { inside } }
}
/// A yes that takes a moment to give, and is let go by lifting the finger. With VoiceOver a double tap does it.
struct Hold: View {
  let words: String, done: () -> Void; init(_ w: String, _ d: @escaping () -> Void) { words = w; done = d }
  @GestureState private var finger = false; @State private var off = false; @State private var task: Task<Void, Never>?; @State private var wide = CGSize.zero; @Environment(\.isEnabled) private var on
  private var pressed: Bool { finger && !off && on }
  var body: some View {
    Text(words).font(.headline).frame(maxWidth: .infinity, minHeight: 56).foregroundStyle(Color.actInk)
      .background { ZStack(alignment: .leading) { Capsule().fill(Color.act.opacity(0.82)); GeometryReader { g in Capsule().fill(Color.act).frame(width: pressed ? g.size.width : 0).animation(pressed ? .linear(duration: 0.8) : .easeOut(duration: 0.2), value: pressed) } } }.clipShape(.capsule).contentShape(.capsule)
      .onGeometryChange(for: CGSize.self) { $0.size } action: { wide = $0 }
      // iOS lets go of `finger` also when something else takes the touch: a scroll, a sheet pulled down, a call.
      .gesture(DragGesture(minimumDistance: 0).updating($finger) { _, f, _ in f = true }.onChanged { v in if !CGRect(origin: .zero, size: wide).insetBy(dx: -12, dy: -12).contains(v.location) { off = true } })
      .onChange(of: pressed) { _, now in task?.cancel(); if now { task = Task { try? await Task.sleep(for: .seconds(0.8)); if !Task.isCancelled { off = true; done() } } } }
      .onChange(of: finger) { _, f in if !f { off = false } }.onDisappear { task?.cancel() }
      .accessibilityElement().accessibilityLabel(words).accessibilityAddTraits(.isButton).accessibilityAction { done() }.accessibilityIdentifier("hold")
  }
}
/// Words with Markdown in them, a paragraph, a list line, a heading or a piece of code at a time.
struct Words: View {
  let text: String; var serif = false; init(_ t: String, serif: Bool = false) { text = t; self.serif = serif }
  private enum Part { case p(String), h(String), li(String, String), code(String) }
  private var parts: [Part] {
    var out: [Part] = [], para: [String] = [], code: [String]?; func flush() { if !para.isEmpty { out.append(.p(para.joined(separator: "\n"))); para = [] } }
    for l in text.components(separatedBy: "\n") {
      if l.hasPrefix("```") { if let c = code { out.append(.code(c.joined(separator: "\n"))); code = nil } else { flush(); code = [] }; continue }
      if code != nil { code!.append(l); continue }
      let t = l.trimmingCharacters(in: .whitespaces)
      if t.isEmpty { flush() } else if t.hasPrefix("#") { flush(); out.append(.h(String(t.drop { $0 == "#" }).trimmingCharacters(in: .whitespaces))) }
      else if t.hasPrefix("- ") || t.hasPrefix("* ") { flush(); out.append(.li("•", String(t.dropFirst(2)))) }
      else if let r = t.range(of: #"^\d{1,3}[.)] "#, options: .regularExpression) { flush(); out.append(.li(t[r].trimmingCharacters(in: .whitespaces), String(t[r.upperBound...]))) } else { para.append(l) }
    }
    if let c = code { out.append(.code(c.joined(separator: "\n"))) }; flush(); return out
  }
  private func rich(_ s: String) -> AttributedString { (try? AttributedString(markdown: s, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(s) }
  var body: some View {
    let design: Font.Design = serif ? .serif : .default
    LazyVStack(alignment: .leading, spacing: 10) { ForEach(Array(parts.enumerated()), id: \.offset) { _, p in
      switch p {
      case .p(let s): Text(rich(s)).font(.system(.body, design: design))
      case .h(let s): Text(rich(s)).font(.system(.title3, design: design).weight(.semibold)).padding(.top, 6)
      case .li(let m, let s): HStack(alignment: .firstTextBaseline, spacing: 8) { Text(m).foregroundStyle(Color.faint).monospacedDigit(); Text(rich(s)) }.font(.system(.body, design: design))
      case .code(let s): ScrollView(.horizontal, showsIndicators: false) { Text(s).font(.system(.footnote, design: .monospaced)).padding(12) }.background(Color.fill, in: .rect(cornerRadius: 12))
      }
    } }.foregroundStyle(Color.ink).textSelection(.enabled).tint(Color(red: 0.45, green: 0.6, blue: 1))
      .environment(\.openURL, OpenURLAction { ["http", "https"].contains($0.scheme?.lowercased() ?? "") ? .systemAction : .discarded })   // a page's words may not open another app
  }
}
func when(_ ms: Double) -> String {
  let d = Date(timeIntervalSince1970: ms / 1000), c = Calendar.current; if ms <= 0 { return "" }
  if c.isDateInToday(d) { return d.formatted(date: .omitted, time: .shortened) }; if c.isDateInYesterday(d) { return "yesterday, \(d.formatted(date: .omitted, time: .shortened))" }; return d.formatted(.dateTime.month(.abbreviated).day().hour().minute())
}
/// A small picture out of a message.
struct Thumb: View { let uri: String?; @State private var i: UIImage?; var body: some View { ZStack { Color.fill; if let i { Image(uiImage: i).resizable().scaledToFill() } }.task(id: uri) { i = await Pictures.small(uri) } } }
