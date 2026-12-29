import PhotosUI
import SwiftUI
import TIAKit

/// Pictures, clips, answers and a table of several, from one place: who first, then which model.
struct Make: View {
  @Environment(App.self) private var app; @FocusState private var on: Bool; @State private var photos: [PhotosPickerItem] = []; @State private var opened: Control?
  private var m: Making { app.make }
  var body: some View {
    @Bindable var m = app.make
    VStack(spacing: 0) {
      HStack { Text("Make").font(.largeTitle.bold()).accessibilityAddTraits(.isHeader); Spacer(); if !m.order.isEmpty { Button { m.anew() } label: { Label("New", systemImage: "square.and.pencil").pill() }.buttonStyle(.plain) }; LinePill() }.padding(.horizontal, 20).padding(.top, 6)
      ScrollView { LazyVStack(alignment: .leading, spacing: 22) {
        Shut(window: true)
        if m.order.isEmpty { Hers(app.her.composer == nil ? "The models are on your Mac. They’re here when it is." : "What shall we make?").padding(.top, 14) }
        ForEach(m.order, id: \.self) { WorkView(id: $0) }
      }.padding(.horizontal, 20).padding(.vertical, 12) }.defaultScrollAnchor(m.order.isEmpty ? .top : .bottom).scrollDismissesKeyboard(.interactively)
      if app.her.composer != nil { composer(m) }
    }
    .onChange(of: on) { _, v in app.typing = v }
    .onChange(of: photos) { _, p in guard !p.isEmpty else { return }; photos = []; Task { for i in p { if let d = try? await i.loadTransferable(type: Data.self) { await m.add(d) } } } }
    .sheet(item: $opened) { c in ControlSheet(id: c.id).presentationDetents([.height(300), .medium]) }
  }
  private func composer(_ m: Making) -> some View {
    @Bindable var m = m
    return VStack(alignment: .leading, spacing: 10) {
      if let w = m.why { HStack { Quiet(w, .warn).accessibilityIdentifier("make-why"); if w.hasPrefix("LocAI has no price") { Spacer(); Button("Send without a price") { m.send(unknownOk: true) }.font(.footnote.weight(.semibold)) } }.padding(.horizontal, 6) }
      strip { ForEach(m.providers) { w in
        let here = m.at == w.id, sits = m.seats.contains(w.id)
        Button { m.turn(to: w.id) } label: { HStack(spacing: 7) { Circle().fill(Color.hue(w.id)).frame(width: 9, height: 9); Text(w.name) }.pill(here).overlay { if sits, !here { Capsule().strokeBorder(Color.hue(w.id), lineWidth: 1.5) } } }.buttonStyle(.plain).accessibilityAddTraits(here ? .isSelected : []).accessibilityIdentifier("who-\(w.id)")
      } }
      strip {
        if let p = m.at { Menu { models(p, m) } label: { HStack(spacing: 5) { Text(name(m.pick)); Image(systemName: "chevron.up.chevron.down").font(.caption2) }.pill() }.accessibilityIdentifier("model") }
        if m.canTable, case .chat = m.pick { table(m) }
        ForEach(m.controls) { control($0, m) }   // at a table: of the one in front, each has its own
      }
      if m.sourcesMax > 0 { sources(m) }
      HStack(alignment: .bottom, spacing: 8) {
        TextField(placeholder(m), text: $m.text, axis: .vertical).lineLimit(1...6).focused($on).padding(.leading, 16).padding(.vertical, 13).accessibilityIdentifier("prompt")
        cost(m)
        Button { on = false; m.send() } label: { Image(systemName: "arrow.up").fontWeight(.semibold).frame(width: 40, height: 40).background(Color.act, in: .circle).foregroundStyle(Color.actInk) }.disabled(m.sending || m.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !app.ready || !app.her.chrome.awake).opacity(m.text.isEmpty ? 0.35 : 1).accessibilityLabel("Send").accessibilityIdentifier("make-send").padding(6)
      }.background(Color.fill, in: .rect(cornerRadius: 24))
    }.buttonStyle(.plain).padding(12).glassEffect(.regular, in: .rect(cornerRadius: 32)).padding(.horizontal, 10).padding(.bottom, 8)
  }
  private func strip(@ViewBuilder _ c: () -> some View) -> some View { ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 7) { c() } }.scrollClipDisabled(false).clipShape(.capsule) }
  private func placeholder(_ m: Making) -> String { switch m.pick { case .maker(let x): x.video ? "Describe the clip" : "Describe the picture"; default: m.table ? "Ask the table" : "Ask \(m.at.flatMap { p in m.providers.first { $0.id == p }?.name } ?? "")" } }
  private func name(_ p: Making.Pick?) -> String { switch p { case .maker(let x): x.label; case .chat(let x): x.label; case nil: "Model" } }
  private func one(_ l: String, _ k: Making.Pick, _ m: Making) -> some View { Button { m.pick = k } label: { if m.pick == k { Label(l, systemImage: "checkmark") } else { Text(l) }; Text(m.price(k)) } }
  @ViewBuilder private func models(_ p: String, _ m: Making) -> some View {
    let a = m.chats(p), b = m.makers(p, video: false), v = m.makers(p, video: true)
    if !a.isEmpty { Section("Answers") { ForEach(a) { one($0.label, .chat($0), m) } } }; if !b.isEmpty { Section("Pictures") { ForEach(b) { one($0.label, .maker($0), m) } } }; if !v.isEmpty { Section("Clips") { ForEach(v) { one($0.label, .maker($0), m) } } }
  }
  /// Asking one more turns the question into a Roundtable.
  private func table(_ m: Making) -> some View {
    @Bindable var m = m
    return Menu {
      Section("Ask them too") { ForEach(app.her.composer?.seats.filter { $0.provider != m.at } ?? []) { s in Toggle(s.label, isOn: .init { m.seats.contains(s.provider) } set: { v in if v { m.seats.append(s.provider) } else { m.seats.removeAll { $0 == s.provider } } }) } }
      if m.table, let c = app.her.composer { Picker("How they talk", selection: .init { m.preset ?? c.startPreset } set: { m.preset = $0 }) { ForEach(c.presets) { Text($0.name).tag($0.id) } }; Picker("Rounds", selection: $m.rounds) { ForEach(Array(c.rounds), id: \.self) { Text("\($0) \($0 == 1 ? "round" : "rounds")").tag($0) } } }
    } label: { Label(m.table ? "\(m.seated.count) at the table" : "Ask more", systemImage: "person.2").pill(m.table) }.menuActionDismissBehavior(.disabled).accessibilityIdentifier("table")
  }
  @ViewBuilder private func control(_ c: Control, _ m: Making) -> some View {
    let v = m.fitted, words = "\(c.label) \(c.words(v))"
    switch c.kind {
    case .switch: Button { m.set(c.id, .bool(v[c.id]?.bool != true)) } label: { Text(c.label).pill(v[c.id]?.bool == true) }.accessibilityValue(c.words(v))
    case .shape, .pick: Menu { Picker(c.label, selection: .init { v[c.id] ?? c.start } set: { m.set(c.id, $0) }) { ForEach(c.options) { o in Text(o.label ?? c.words([c.id: o.value])).tag(o.value) } } } label: { HStack(spacing: 5) { Text(c.label).foregroundStyle(Color.faint); Text(c.words(v)) }.pill() }.accessibilityLabel(words)
    default: Button { opened = c } label: { HStack(spacing: 5) { Text(c.label).foregroundStyle(Color.faint); Text(c.words(v)) }.pill() }.accessibilityLabel(words)
    }
  }
  private func sources(_ m: Making) -> some View {
    HStack(spacing: 8) {
      ForEach(m.sources) { s in ZStack(alignment: .topTrailing) { Group { if let i = s.small { Image(uiImage: i).resizable().scaledToFill() } else { Thumb(uri: s.thumb) } }.frame(width: 52, height: 52).clipShape(.rect(cornerRadius: 12)); Button { m.sources.removeAll { $0.id == s.id } } label: { Image(systemName: "xmark.circle.fill").symbolRenderingMode(.palette).foregroundStyle(.white, .black.opacity(0.6)) }.accessibilityLabel("Leave this picture out").offset(x: 5, y: -5) } }
      if m.sources.count < m.sourcesMax { PhotosPicker(selection: $photos, maxSelectionCount: m.sourcesMax - m.sources.count, matching: .images) { Label("Start from a picture", systemImage: "photo.badge.plus").pill() }.accessibilityIdentifier("add-source"); Button { on = false; app.sheet = .source } label: { Image(systemName: "camera").pill() }.accessibilityLabel("Take a picture to start from").accessibilityIdentifier("take-source") }
    }
  }
  /// The price, and the most one send may cost. Both by the Mac's own arithmetic.
  private func cost(_ m: Making) -> some View {
    let e = m.estimate, over: Bool = { if case .no = m.held { return true }; return false }()
    return Menu {
      Section(app.spend.map { $0.capUsd > 0 ? "\(usd($0.spentUsd)) of \(usd($0.capUsd)) today" : "\(usd($0.spentUsd)) today" } ?? "One send") {
        Picker("Hard Stop", selection: .init { app.hardStop ?? -1 } set: { app.hardStop = $0 < 0 ? nil : $0 }) { ForEach(stops, id: \.self) { Text("Nothing over \(usd($0))").tag($0) }; Text("No Hard Stop").tag(-1.0) }
      }
    } label: { Text(e.map { "≈\(usd($0))" } ?? "No price").font(.footnote.weight(.medium)).monospacedDigit().foregroundStyle(over ? Color.warn : Color.soft).frame(minHeight: 44).padding(.bottom, 4) }.accessibilityLabel("About \(e.map(usd) ?? "no price"). Hard Stop \(app.hardStop.map(usd) ?? "off")").accessibilityIdentifier("cost")
  }
  private var stops: [Double] { let r = app.her.composer?.hardStopRange ?? 0.05...5; return Set([0.05, 0.1, 0.25, 0.5, 1, 2, 3, 5, app.hardStop ?? 1]).filter { r.contains($0) }.sorted() }
}
/// A slider, a set of tools, or words of its own.
private struct ControlSheet: View {
  let id: String; @Environment(App.self) private var app; @Environment(\.dismiss) private var dismiss
  var body: some View {
    let m = app.make, v = m.fitted
    if let c = m.controls.first(where: { $0.id == id }) {
      ScrollView { VStack(alignment: .leading, spacing: 16) {
        HStack { Text(c.label).font(.title3.weight(.semibold)); Spacer(); Text(c.words(v)).foregroundStyle(Color.soft).monospacedDigit() }
        switch c.kind {
        case .range: Slider(value: .init { v[c.id]?.double ?? (c.min + c.max) / 2 } set: { m.set(c.id, .number($0)) }, in: c.min...max(c.min + c.step, c.max), step: c.step).tint(Color.hue(m.at ?? "")).accessibilityLabel(c.label); if let n = c.none { Button(n) { m.set(c.id, .null) }.buttonStyle(Act(quiet: true)) }
        case .many: ForEach(c.options) { o in Toggle(o.label ?? o.id, isOn: .init { v[c.id]?.array.contains(o.value) == true } set: { on in m.set(c.id, .array((v[c.id]?.array ?? []).filter { $0 != o.value } + (on ? [o.value] : []))) }).tint(.green); if let b = o.blurb { Quiet(b) } }
        default: TextField(c.label, text: .init { v[c.id]?.string ?? "" } set: { m.set(c.id, .string($0)) }, axis: .vertical).lineLimit(3...8).padding(14).pane()
        }
        if let n = c.note { Quiet(n) }; Button("Done") { dismiss() }.buttonStyle(Act())
      }.padding(24) }.presentationBackground(.regularMaterial)
    }
  }
}
private struct WorkView: View {
  let id: String; @Environment(App.self) private var app
  var body: some View {
    let w = app.her.works[id], q = app.make.asked[id]
    VStack(alignment: .leading, spacing: 10) {
      if let q { HStack { Spacer(minLength: 50); Text(q.text).padding(.horizontal, 16).padding(.vertical, 11).background(Color.pane, in: .rect(cornerRadius: 20)) } }
      if let w {
        ForEach(w.turns) { t in VStack(alignment: .leading, spacing: 6) { Text(t.label ?? t.speaker.capitalized).font(.footnote.weight(.semibold)).foregroundStyle(Color.hue(t.speaker)); Words(t.text); if let l = t.line { Quiet(l) } }.padding(.leading, 12).overlay(alignment: .leading) { Capsule().fill(Color.hue(t.speaker)).frame(width: 2.5) } }
        if w.turns.isEmpty, !w.text.isEmpty { Words(w.text) }
        if !w.pictures.isEmpty { let one = w.pictures.count == 1; LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: one ? 1 : 2), spacing: 8) { ForEach(w.pictures) { p in Button { app.sheet = .picture(Shot(id: p.id, ratio: p.ratio, seconds: p.seconds, prompt: q?.text, label: q?.who, thumb: p.thumb)) } label: { Thumb(uri: p.thumb).aspectRatio(p.ratio, contentMode: .fit).frame(maxHeight: one ? 420 : nil).clipShape(.rect(cornerRadius: 18)) }.buttonStyle(.plain).accessibilityLabel("Open the picture").accessibilityIdentifier("made") } } }
        HStack(spacing: 10) {
          if !w.done { ProgressView(value: w.percent.map { min(1, $0 / 100) }).progressViewStyle(.circular).controlSize(.small) }
          Text([w.line ?? (w.done ? nil : w.asking ? "Asking your Mac" : "Under way"), w.note, w.done ? w.label ?? q?.who : q?.who, w.done && w.priced ? w.spentUsd.map(usd) ?? "price not settled" : nil].compactMap { $0 }.joined(separator: " · ")).font(.caption).foregroundStyle(w.done && !w.ok ? Color.warn : Color.faint); Spacer()
          if !w.done { Button("Stop") { Task { let a = await app.home?.halt(id); if a?.ok != true { app.say(toast: a?.reason ?? "That could not be stopped.") } } }.font(.caption.weight(.semibold)).buttonStyle(.bordered).buttonBorderShape(.capsule).accessibilityIdentifier("make-stop") }
        }
      }
    }
  }
}
