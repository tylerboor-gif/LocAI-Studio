import SwiftUI
import TIAKit

struct TIAScreen: View { @Environment(App.self) private var app; var body: some View { switch app.face { case .now: Now(); case .thread: Conversation(); case .talk: TalkFace() } } }

struct Now: View {
  @Environment(App.self) private var app
  private var hello: String { let h = Calendar.current.component(.hour, from: .now); return h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening" }
  private var line: String {
    let n = app.waitingCount
    if !app.ready { return app.line.tone == .shut ? "I can’t reach home from here, boss." : app.line.pill == "On her own" ? OnHerOwn.ready == .yes ? "No signal, boss. I’m slower on my own." : "No signal, boss. Write, and I get it when I’m home." : "One moment. I’m finding home." }
    if n > 0 { return "\(hello), boss. \(n == 1 ? "One thing needs" : "\(n) things need") your decision." }; return app.her.liveReply != nil ? "I’m in the middle of an answer." : "\(hello), boss."
  }
  private var next: String? {
    guard app.ready else { return nil }; if app.her.visual == "listening", !app.her.floorPhone { return "Your Mac is listening to you now." }
    if let t = app.her.today.first(where: { $0.kind != "idea" && $0.kind != "suggestion" }) { return "\(t.kind == "yours" ? "On your list" : t.kind == "hers" ? "On mine" : "Noted"): \(t.line)" }; return app.her.errands.first.map { "I’m on: \($0.line)" }
  }
  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack { Spacer(); LinePill() }.padding(.top, 6)
      ScrollView { VStack(alignment: .leading, spacing: 16) {
        Group { if let v = app.film.view, let l = v.line { FilmLine(line: l, said: v.said) } else { Hers(line, .largeTitle) } }.accessibilityIdentifier("hello").padding(.top, 26)
        if let w = app.line.why { Quiet(w, .soft) }
        if app.ready, let a = app.her.approvals.first { need(a.title, a.macOnly ? "Look at it here, answer it on your Mac" : "Look, then say yes or no") { app.sheet = .approval(a.requestId) } }
        else if app.ready, let n = app.elsewhere.first { need(n.line, "See Today") { app.place = .today } }
        if let next { Text(next).font(.subheadline).foregroundStyle(Color.soft) }
      }.frame(maxWidth: .infinity, alignment: .leading) }.scrollBounceBehavior(.basedOnSize)
      Spacer(minLength: 0)
      HStack(alignment: .center) {
        round("keyboard", "Type to TIA", "type") { app.face = .thread }
        Spacer()
        Button { if app.ready { app.startTalk() } else { app.face = .thread } } label: { VStack(spacing: 4) { Text(app.ready ? "Tap to talk" : "Type to her").font(.title3.weight(.semibold)); Text(app.ready ? "your Mac hears you through this iPhone" : "her voice comes back with your Mac").font(.caption).foregroundStyle(Color.soft).multilineTextAlignment(.center) }.frame(minWidth: 170, minHeight: 92).contentShape(.rect) }.buttonStyle(.plain).shadow(color: .black.opacity(0.9), radius: 6).environment(\.colorScheme, .dark).accessibilityIdentifier("talk")   // she is dark by day too, so words on her are always light
        Spacer()
        round("camera", "Show TIA something", "show") { app.sheet = .camera }.disabled(!app.ready).opacity(app.ready ? 1 : 0.4)
      }.padding(.bottom, 26)
    }.padding(.horizontal, 22).onAppear { Opened.mark("screen") }
  }
  private func need(_ a: String, _ b: String, _ f: @escaping () -> Void) -> some View { Button(action: f) { HStack { VStack(alignment: .leading, spacing: 3) { Text(a).font(.headline).multilineTextAlignment(.leading); Text(b).font(.footnote).foregroundStyle(Color.soft) }; Spacer(); Image(systemName: "chevron.right").foregroundStyle(Color.warn) }.padding(16).pane() }.buttonStyle(.plain).accessibilityIdentifier("need") }
  private func round(_ i: String, _ l: String, _ id: String, _ f: @escaping () -> Void) -> some View { Button(action: f) { Image(systemName: i).font(.system(size: 21)).frame(width: 58, height: 58) }.buttonStyle(.plain).glassEffect(.regular.interactive(), in: .circle).accessibilityLabel(l).accessibilityIdentifier(id) }
}

struct Conversation: View {
  @Environment(App.self) private var app; @State private var text = ""; @FocusState private var on: Bool
  private enum Item: Identifiable { case hers(Turn, Bool), sending(Sending), own(OwnTurn), waits(Waiting); var id: String { switch self { case .hers(let t, _): t.id; case .sending(let s): "s\(s.id)"; case .own(let o): o.id; case .waits(let w): w.id } } }
  private var items: [Item] {
    var out: [(Double, Item)] = [], last = 0.0
    for t in app.her.turns { out.append((t.at, .hers(t, t.at - last > 1_800_000))); last = t.at }
    out += app.own.map { ($0.at, .own($0)) }; if !app.own.isEmpty { out.sort { $0.0 < $1.0 } }
    return out.map(\.1) + app.her.sending.map { .sending($0) } + app.waiting.map { .waits($0) }
  }
  private var alone: Bool { !app.ready }
  var body: some View {
    VStack(spacing: 0) {
      HStack { Button { on = false; app.face = .now } label: { Label("TIA", systemImage: "chevron.down").pill() }.buttonStyle(.plain).accessibilityIdentifier("back"); Spacer(); LinePill() }.padding(.horizontal, 18).padding(.vertical, 6)
      ScrollView { LazyVStack(alignment: .leading, spacing: 18) {
        if items.isEmpty { Hers(app.ready ? "Nothing said yet today. What’s on your mind?" : "Our conversation is on your Mac. It’s here again when the line is.").padding(.top, 20) }
        ForEach(items) { row($0) }
      }.padding(.horizontal, 20).padding(.vertical, 12) }.defaultScrollAnchor(.bottom).scrollDismissesKeyboard(.interactively).accessibilityIdentifier("conversation")
      if alone { Quiet(OnHerOwn.ready == .yes ? "On her own: this iPhone’s model answers, with none of her memory or abilities." : { if case .no(let w) = OnHerOwn.ready { return "Your message waits here, and goes to her when your Mac is back. \(w)" }; return "" }(), .soft).padding(.horizontal, 24).padding(.bottom, 6).accessibilityIdentifier("alone") }
      HStack(alignment: .bottom, spacing: 8) {
        TextField("Message TIA", text: $text, axis: .vertical).lineLimit(1...6).focused($on).padding(.leading, 18).padding(.vertical, 14).accessibilityIdentifier("message")
        if app.busy, text.isEmpty { Button { app.stopReply() } label: { Image(systemName: "stop.fill").frame(width: 40, height: 40).background(Color.act, in: .circle).foregroundStyle(Color.actInk) }.accessibilityLabel("Stop this reply").padding(6) }
        else { Button { app.send(text); text = "" } label: { Image(systemName: "arrow.up").fontWeight(.semibold).frame(width: 40, height: 40).background(Color.act, in: .circle).foregroundStyle(Color.actInk) }.disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty).opacity(text.isEmpty ? 0.35 : 1).accessibilityLabel("Send").accessibilityIdentifier("send").padding(6) }
      }.buttonStyle(.plain).glassEffect(.regular, in: .rect(cornerRadius: 26)).padding(.horizontal, 14).padding(.bottom, 8)
    }.onChange(of: on) { _, v in app.typing = v }
  }
  private func mine(_ t: String) -> some View { HStack { Spacer(minLength: 50); Text(t).padding(.horizontal, 16).padding(.vertical, 11).background(Color.fill, in: .rect(cornerRadius: 20)).textSelection(.enabled) } }
  /// The Mac says "from" and the phone's name; from this one it needs no saying.
  private func mineHere(_ f: String) -> Bool { f == app.her.device || f == "from \(app.paired?.name ?? "")" }
  private func small(_ t: String, right: Bool = false) -> some View { Text(t).font(.caption).foregroundStyle(Color.faint).frame(maxWidth: .infinity, alignment: right ? .trailing : .leading) }
  @ViewBuilder private func row(_ i: Item) -> some View {
    switch i {
    case .hers(let t, let gap):
      VStack(alignment: .leading, spacing: 6) {
        if gap { Text(when(t.at)).font(.caption).foregroundStyle(Color.faint).frame(maxWidth: .infinity) }
        if t.mine { mine(t.text); if let f = t.from { if !mineHere(f) { small(f.prefix(1).uppercased() + f.dropFirst(), right: true) } } else if t.home { small("Said at your Mac", right: true) } }
        else {
          if t.text.isEmpty, !t.done { Hers("…", .body) } else { Words(t.text, serif: true) }
          if let th = t.thought, !th.isEmpty { DisclosureGroup("What she thought") { Text(th).font(.footnote).foregroundStyle(Color.soft).frame(maxWidth: .infinity, alignment: .leading) }.font(.caption).foregroundStyle(Color.faint) }
          let foot = [t.cancelled ? "Stopped" : t.done ? nil : t.text.isEmpty ? "Thinking" : "Still writing", t.label, t.spentUsd.flatMap { $0 > 0 ? usd($0) : nil }].compactMap { $0 }.joined(separator: " · "); if !foot.isEmpty { small(foot) }
        }
      }
    case .sending(let s):
      VStack(alignment: .trailing, spacing: 6) { mine(s.text).opacity(s.state == .failed ? 0.6 : 1); small(s.state == .failed ? s.why ?? "It did not arrive." : s.state == .sent ? "With your Mac" : app.ready ? "Sending" : "Waits for the line", right: true)
        if s.state == .failed { HStack { Button("Send again") { app.home?.drop(s.id); app.send(s.text) }; Button("Leave it") { app.home?.drop(s.id) } }.font(.footnote.weight(.semibold)) } }
    case .own(let o):
      if o.mine { mine(o.text) } else {
        VStack(alignment: .leading, spacing: 6) { if o.failed { Quiet(o.text, .warn) } else if o.text.isEmpty { Text("…") } else { Words(o.text) }
          HStack { Label("This iPhone, on her own", systemImage: "iphone").font(.caption).foregroundStyle(Color.faint); Spacer(); if o.done { Button("Ask her at home") { app.askAtHome(o) }.font(.caption.weight(.semibold)) } } }.accessibilityIdentifier("own")
      }
    case .waits(let w): VStack(alignment: .trailing, spacing: 6) { mine(w.text).opacity(0.7); HStack { small("Goes to her when your Mac is back", right: true); Button("Leave it") { app.waiting.removeAll { $0.id == w.id } }.font(.caption.weight(.semibold)) } }
    }
  }
}

struct TalkFace: View {
  @Environment(App.self) private var app; @Environment(\.openURL) private var open
  private var t: TalkState { app.talking }
  private var state: (String, String) {
    if t.muted { return ("Muted", "the microphone is shut") }
    switch t.phase { case .off: return ("Not listening", "tap to talk"); case .asking: return ("Asking your Mac", "the microphone is still shut"); case .busy: return (t.busyPhone ? "Another phone is talking" : "Your Mac is listening", "the microphone here is shut"); case .listening: return ("Listening", "this iPhone is her ears"); case .thinking: return ("Thinking", "on your Mac"); case .speaking: return ("Speaking", "her own voice, from your Mac"); case .blocked: return ("Not listening", "the microphone is shut"); case .lost: return ("Not listening", "it was interrupted") }
  }
  private var asked: Int? { t.asked.flatMap { a in app.her.turns.lastIndex { $0.asked == a } } }
  var body: some View {
    GeometryReader { g in VStack(spacing: 0) {
      ZStack { VStack(spacing: 1) { Text(state.0).font(.headline).accessibilityIdentifier("talk-state"); Text(state.1).font(.caption).foregroundStyle(Color.soft) }
        HStack { Button { app.endTalk() } label: { Image(systemName: "chevron.down").pill() }.accessibilityLabel("Back, and stop listening"); Spacer(); Button { app.endTalk(to: .thread) } label: { Image(systemName: "keyboard").pill() }.accessibilityLabel("Type instead") }.buttonStyle(.plain) }.padding(.top, 6)
      Button { app.talk?.cut() } label: { Color.clear.contentShape(.rect) }.buttonStyle(.plain).frame(height: g.size.height * 0.42).disabled(t.phase != .speaking && t.phase != .thinking).accessibilityLabel("Stop her and speak")
      ScrollView { VStack(alignment: .leading, spacing: 14) {
        if let i = asked { Text(app.her.turns[i].text).foregroundStyle(Color.soft); if let r = app.her.turns[(i + 1)...].first(where: { !$0.mine }), !r.text.isEmpty { Hers(r.text) } }
        if !t.hearing.isEmpty { Text(t.hearing).foregroundStyle(Color.soft) }
        if t.phase == .listening, asked == nil, t.hearing.isEmpty { Text("I’m listening.").font(.system(.title2, design: .serif)).foregroundStyle(Color.soft) }
        if let w = t.why { Text(w).foregroundStyle(Color.soft).accessibilityIdentifier("talk-why") }; if let s = t.silent { Quiet(s) }
        if t.phase == .speaking { Quiet("Tap her to cut in.") }
      }.frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 16) }.defaultScrollAnchor(.bottom).scrollBounceBehavior(.basedOnSize)
      switch t.phase {
      case .busy: if t.mayTake { Button("Talk here instead") { Task { await app.talk?.start(take: true) } }.buttonStyle(Act()).accessibilityIdentifier("take") }; Button("Leave it there") { app.endTalk() }.buttonStyle(Act(quiet: true)).padding(.top, 8)
      case .off, .blocked, .lost: if t.denied { Button("Open Settings") { open(URL(string: UIApplication.openSettingsURLString)!) }.buttonStyle(Act()) } else { Button("Talk") { app.startTalk() }.buttonStyle(Act()).disabled(!app.ready).accessibilityIdentifier("again") }; Button("Done") { app.endTalk() }.buttonStyle(Act(quiet: true)).padding(.top, 8)
      default: HStack(spacing: 34) { key(t.muted ? "mic.slash.fill" : "mic.fill", t.muted ? "Unmute" : "Mute", on: t.muted) { Task { await app.talk?.mute(!t.muted) } }; key("xmark", "End", red: true) { app.endTalk() } }
      }
    }.padding(.horizontal, 22).padding(.bottom, 14) }
  }
  private func key(_ i: String, _ l: String, on: Bool = false, red: Bool = false, _ f: @escaping () -> Void) -> some View { VStack(spacing: 6) { Button(action: f) { Image(systemName: i).font(.title3.weight(.semibold)).frame(width: 68, height: 68).foregroundStyle(on ? Color.actInk : red ? Color.white : Color.ink).background(on ? AnyShapeStyle(Color.act) : red ? AnyShapeStyle(Color(red: 0.8, green: 0.13, blue: 0.17)) : AnyShapeStyle(Color.fill), in: .circle) }.buttonStyle(.plain).accessibilityLabel(l).accessibilityIdentifier(l.lowercased()); Text(l).font(.caption).foregroundStyle(Color.soft).accessibilityHidden(true) } }
}
