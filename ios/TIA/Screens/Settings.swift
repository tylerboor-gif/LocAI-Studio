import SwiftUI
import TIAKit

/// Who answers, what she may do, and this iPhone. From here she can only be allowed less: more is given at the Mac.
struct SettingsSheet: View {
  @Environment(App.self) private var app; @Environment(\.dismiss) private var dismiss
  var body: some View {
    NavigationStack {
      BrainsPage().navigationTitle("Who answers").toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done", systemImage: "xmark") { dismiss() }.accessibilityIdentifier("settings-done") } }
        .navigationDestination(for: Page.self) { p in switch p { case .abilities: AbilitiesPage().navigationTitle("Abilities"); case .phone: PhonePage().navigationTitle("This iPhone") } }
    }.presentationBackground(Color.sky).presentationDragIndicator(.visible)
  }
}
private enum Page: Hashable { case abilities, phone }
private struct Listing<C: View>: View { @ViewBuilder let inside: C; var body: some View { ScrollView { VStack(alignment: .leading, spacing: 0) { inside }.padding(.horizontal, 20).padding(.bottom, 32) }.background(Color.sky).navigationBarTitleDisplayMode(.inline) } }
private struct Door<P: Hashable>: View {
  let to: P, icon: String, title: String, sub: String, id: String
  var body: some View { NavigationLink(value: to) { Row(icon, title, sub, end: { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.faint) }) }.buttonStyle(.plain).accessibilityIdentifier(id) }
}
/// A switch that says what it does, and does it only when the answer is in.
private struct Flip: View {
  let title: String, sub: String?, id: String, on: Bool, tap: (Bool) -> Void
  init(_ t: String, _ s: String? = nil, id: String, on: Bool, _ f: @escaping (Bool) -> Void) { title = t; sub = s; self.id = id; self.on = on; tap = f }
  var body: some View { Toggle(isOn: .init { on } set: { tap($0) }) { VStack(alignment: .leading, spacing: 2) { Text(title); if let sub { Text(sub).font(.footnote).foregroundStyle(Color.faint) } } }.tint(.green).padding(.vertical, 11).overlay(alignment: .bottom) { Rectangle().fill(Color.hair).frame(height: 0.5) }.accessibilityIdentifier(id) }
}

private struct BrainsPage: View {
  @Environment(App.self) private var app; @State private var busy: String?; @State private var why: String?
  var body: some View {
    Listing {
      Row(app.ready ? "macbook" : "macbook.slash", app.line.pill, app.ready ? "Her mind, memory and keys are on your Mac\(app.her.home.map { ", LocAI \($0)" } ?? "")" : nil, tone: app.line.tone == .ok ? .good : app.line.tone == .wait ? .warn : .bad).accessibilityIdentifier("line-state")
      if !app.ready { Quiet(app.line.why ?? "Finding your Mac…", .soft).padding(.vertical, 8) } else if !app.her.chrome.awake { Quiet("LocAI’s window is closed there. She answers without it.").padding(.vertical, 8) }
      if let b = app.her.brains { brains(b) } else { Quiet(app.ready ? "Your Mac has not said yet who can answer." : "The list comes from your Mac.").padding(.vertical, 12) }
      if let why { Quiet(why, .bad).padding(.vertical, 8).accessibilityIdentifier("brain-why") }
      if let s = app.spend { spending(s) }
      Head("More")
      Door(to: Page.abilities, icon: "checkmark.shield", title: "Abilities", sub: "What she may do. Tighten it from here", id: "abilities")
      Door(to: Page.phone, icon: "iphone", title: "This iPhone", sub: "How she looks, notices, and leaving", id: "phone")
    }
  }
  @ViewBuilder private func brains(_ b: TIAKit.Brains) -> some View {
    // Home names the Mac's own brain; its id is the one the list has under that name.
    if b.yours, let m = b.macName {
      Row("macbook", "At your Mac: \(m)", "This iPhone has a brain of its own for now", end: { if let x = b.list.first(where: { $0.id == b.macId || b.macId == nil && $0.name == m }) { Button("Use that") { pick(x) }.font(.footnote.weight(.semibold)).buttonStyle(.bordered).buttonBorderShape(.capsule).disabled(!app.ready || busy != nil).accessibilityIdentifier("use-mac") } })
    }
    if b.fixed { Quiet("\(b.chosen.name) answers on your Mac now, and that one has no other brain behind it. Choose another there first.").padding(.vertical, 10) }
    let free = b.list.filter { !$0.paid }, paid = b.list.filter(\.paid)
    if !free.isEmpty { Head("Free"); ForEach(free) { row($0, b) } }
    Head("Paid"); if paid.isEmpty { Quiet("Paid brains are off. Turn them on at your Mac.").padding(.vertical, 8) } else { ForEach(paid) { row($0, b) } }
  }
  private func row(_ x: Brain, _ b: TIAKit.Brains) -> some View {
    let on = b.chosen.id == x.id
    return Button { if !on { pick(x) } } label: { Row(on ? "largecircle.fill.circle" : "circle", x.name, busy == x.id ? "Asking your Mac…" : on ? (b.yours ? "Answers this iPhone" : "Answers now, here and on your Mac") : x.paid ? "For this iPhone’s messages only" : "For your Mac and this iPhone", tone: on ? .ink : .faint) }
      .buttonStyle(.plain).disabled(!app.ready || busy != nil).accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier("brain-\(x.id)")
  }
  private func pick(_ x: Brain) {
    guard busy == nil, let h = app.home else { return }; busy = x.id; why = nil
    Task { let a = await h.send("brain.pick", ["brain": .string(x.id)]); busy = nil; if a.ok { await h.lookSpend() } else { why = a.reason ?? "Your Mac did not change it." } }
  }
  @ViewBuilder private func spending(_ s: Spend) -> some View {
    let lower = Array([20.0, 10, 5, 3, 2, 1].filter { s.capUsd <= 0 || $0 < s.capUsd }.prefix(3))
    Head("What this iPhone spends")
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline) { Text(usd(s.spentUsd)).font(.title2.weight(.semibold)).monospacedDigit(); Text((s.capUsd > 0 ? "of \(usd(s.capUsd)) today" : "today, with no limit") + (s.heldUsd > 0 ? ", and \(usd(s.heldUsd)) held for what is being answered" : "")).font(.footnote).foregroundStyle(Color.soft) }.accessibilityElement(children: .combine).accessibilityIdentifier("spend")
      if s.capUsd > 0 { ProgressView(value: min(1, max(0, (s.spentUsd + s.heldUsd) / s.capUsd))).tint(Color.warn).accessibilityHidden(true) }
      if !lower.isEmpty { HStack(spacing: 8) { Text("Lower it to").font(.footnote).foregroundStyle(Color.faint); ForEach(lower, id: \.self) { n in Button { Task { if await app.ask("control.set", ["control": "phone-spend-cap", "value": .number(n)], done: "At most \(usd(n)) a day from this iPhone. Raise it on your Mac.") { await app.home?.lookSpend() } } } label: { Text(usd(n)).pill() }.buttonStyle(.plain).disabled(!app.ready).accessibilityLabel("Lower the daily limit to \(usd(n))").accessibilityIdentifier("cap-\(Int(n))") } } }
    }.padding(.vertical, 8)
  }
}

private struct AbilitiesPage: View {
  @Environment(App.self) private var app; @State private var asking: Ask?; @State private var busy = false
  private struct Ask { let control: String, value: Bool, question: String, yes: String, done: String }
  private var groups: [(name: String, list: [TIAKit.Switch])] { var out: [(name: String, list: [TIAKit.Switch])] = []; for s in app.her.controls?.switches ?? [] { let g = s.group ?? "Other"; if let i = out.firstIndex(where: { $0.name == g }) { out[i].list.append(s) } else { out.append((g, [s])) } }; return out }
  var body: some View {
    Listing {
      Quiet("These are your Mac’s own switches. Turn one off here at any time; turning one on is done at your Mac.").padding(.vertical, 12)
      if !app.ready { Shut() }
      Group {
        Head("At once")
        let zero = app.her.controls?.zeroEgress == true
        Flip("Zero-egress", "Nothing leaves your Mac", id: "zero-egress", on: zero) { on in if on { asking = Ask(control: "zero-egress", value: true, question: "Turn Zero-egress on? Nothing leaves your Mac then, this iPhone’s line included. Only your Mac can turn it off again.", yes: "Turn it on", done: "Zero-egress is on.") } else { atMac() } }
        Flip("Remote access", "Phones may reach her", id: "remote-access", on: app.ready) { on in if on { atMac() } else { asking = Ask(control: "remote-access", value: false, question: "Turn Remote access off for every phone? You turn it on again at your Mac.", yes: "Turn it off", done: "Remote access is off.") } }
        ForEach(groups, id: \.name) { g in Head(g.name); ForEach(g.list) { s in
          Flip(s.label, id: "switch-\(s.id)", on: s.on) { on in if on { atMac() } else { asking = Ask(control: s.id, value: false, question: "Turn “\(s.label)” off? You can only turn it on again at your Mac.", yes: "Turn it off", done: "\(s.label) is off.") } }
        } }
      }.disabled(!app.ready || busy)
      if app.her.controls == nil { Quiet(app.ready ? "Your Mac has not said yet." : "They come from your Mac.").padding(.vertical, 12) }
    }
    .confirmationDialog(asking?.question ?? "", isPresented: .init { asking != nil } set: { if !$0 { asking = nil } }, titleVisibility: .visible) { if let a = asking { Button(a.yes, role: .destructive) { set(a) }; Button("Leave it", role: .cancel) {} } }
  }
  private func atMac() { app.say(toast: "Change it on your Mac. From this iPhone she can only be allowed less.") }
  private func set(_ a: Ask) { busy = true; Task { defer { busy = false }; await app.ask("control.set", ["control": .string(a.control), "value": .bool(a.value)], done: a.done) } }
}

private struct PhonePage: View {
  @Environment(App.self) private var app; @Environment(\.openURL) private var open
  @State private var notices = Notices.on; @State private var refused = false; @State private var leaving = false; @State private var busy = false
  var body: some View {
    @Bindable var app = app
    Listing {
      Row("iphone", app.paired?.name ?? "This iPhone", app.line.pill).accessibilityIdentifier("phone-name")
      Row("key", "Its own key", "Made here, and it cannot leave. Your Mac keeps the public half")
      Head("How she looks here")
      Picker("Light", selection: $app.sky) { Text("As iOS").tag("auto"); Text("Night").tag("night"); Text("Day").tag("day") }.pickerStyle(.segmented).padding(.vertical, 8).accessibilityIdentifier("sky")
      Flip("Calm", "She moves slower. Reduce Motion in iOS goes further", id: "calm", on: app.calm) { app.calm = $0 }
      Row("play.circle", "Replay First Light", "The opening, with its sound. By itself it plays once a day") { app.playFilm(asked: true) }.disabled(UIAccessibility.isReduceMotionEnabled).accessibilityIdentifier("replay")
      Quiet(FirstLight.credit).padding(.vertical, 8)
      Head("What one send may cost")
      Flip("Hard Stop", app.hardStop.map { "Nothing over \(usd($0)) leaves this iPhone. Set the amount in Make, by the price" } ?? "Off. Only this iPhone’s daily limit holds", id: "hard-stop", on: app.hardStop != nil) { app.hardStop = $0 ? app.her.composer?.hardStop ?? 1 : nil }
      Head("Talking")
      Flip("Keep talking when locked", "A talk goes on with the phone locked or another app open, and ends by itself after 60 seconds of silence. Off, the microphone shuts when you leave", id: "keep-talking", on: app.keepTalking) { app.keepTalking = $0 }
      Head("Notices")
      Flip("Notices on this iPhone", "Only that something waits, never what", id: "notices", on: notices) { on in notices = on; Task { notices = await Notices.turn(on); refused = on && !notices } }
      Quiet("iOS decides when TIA may look, so a notice can come late: minutes, or hours. Do not wait for one when it matters.").padding(.vertical, 10)
      if refused { Button("Allow notices in Settings") { if let u = URL(string: UIApplication.openNotificationSettingsURLString) { open(u) } }.buttonStyle(Act(quiet: true)) }
      Head("When your Mac is away")
      switch OnHerOwn.ready {
      case .yes: Row("cpu", "This iPhone’s own model is ready", "It answers simple things as text, with none of her memory, abilities or voice", tone: .good).accessibilityIdentifier("own-model")
      case .no(let w): Row("cpu", "No model here now", "\(w) Until then your messages wait for your Mac.", tone: .warn).accessibilityIdentifier("own-model")
      }
      Head("Leave")
      if leaving {
        Quiet("This deletes this iPhone’s key and takes the phone off your Mac’s list. To come back you pair again." + (app.ready ? "" : " Your Mac cannot be told now: take this iPhone off the list there yourself, in TIA › Settings › System & Remote."), app.ready ? .soft : .warn).padding(.vertical, 10)
        Hold(busy ? "Wiping…" : "Hold to unpair and wipe") { leave() }.disabled(busy); Button("Keep it") { leaving = false }.buttonStyle(Act(quiet: true)).disabled(busy).padding(.top, 8)
      } else { Button("Unpair this iPhone") { leaving = true }.buttonStyle(Act(quiet: true)).padding(.top, 8).accessibilityIdentifier("unpair") }
      Quiet("TIA \(App.version)").padding(.top, 24)
    }.task { notices = Notices.on }
  }
  private func leave() {
    guard !busy else { return }; busy = true; let app = app
    Task { let told = await app.unpair(); app.say(toast: told ? "Unpaired. This iPhone’s key is gone, here and on your Mac." : "This iPhone’s key is gone. Your Mac was not told: take the phone off its list there, in TIA › Settings › System & Remote.") }
  }
}
