import SwiftUI
import TIAKit

struct Today: View {
  @Environment(App.self) private var app; @State private var closing: Line?
  private func lines(_ k: String) -> [Line] { app.her.today.filter { $0.kind == k } }
  var body: some View {
    ScrollView { LazyVStack(alignment: .leading, spacing: 0) {
      Title("Today"); Shut().padding(.top, 8)
      if app.waitingCount > 0 {
        Head("Needs your decision")
        ForEach(app.her.approvals) { a in Row(["spend": "dollarsign.circle", "send": "paperplane", "delete": "trash"][a.tier] ?? "checkmark.shield", a.title, a.macOnly ? "Answered on your Mac" : "You can say yes here", tone: .warn) { app.sheet = .approval(a.requestId) }.accessibilityIdentifier("approval") }
        ForEach(app.elsewhere) { n in if let r = app.result(n) { Row("checkmark.seal", n.line, "Look at it here", tone: .warn) { app.sheet = .review(r.id) } } else { Row("macbook", n.line, "Open it on your Mac", tone: .warn) } }
      }
      Head("What I’m doing"); if app.her.errands.isEmpty { Quiet("Nothing on the go.").padding(.vertical, 8) }
      ForEach(app.her.errands) { e in Row("figure.walk", e.line, e.kind.replacingOccurrences(of: "-", with: " ").capitalized, end: { Button("Stop") { closing = e }.font(.footnote.weight(.semibold)).buttonStyle(.bordered).buttonBorderShape(.capsule).disabled(!app.ready) }) }
      part("Your list", "person", lines("yours"), app.her.counts["yours"]); part("On my list", "checklist", lines("hers")); part("Suggestions", "lightbulb", lines("suggestion"), app.her.counts["suggestions"]); part("Ideas", "sparkle", lines("idea"), app.her.counts["ideas"])
      part("What I noted", "note.text", app.her.today.filter { !["yours", "hers", "suggestion", "idea"].contains($0.kind) })
      if !app.her.notices.isEmpty { Head("From TIA"); ForEach(app.her.notices.suffix(6).reversed()) { Row("bubble", $0.text, when($0.at)) } }
      if !app.finished.isEmpty || app.her.sleptAt != nil { Head("While you were away") }
      ForEach(app.finished) { d in if let r = app.result(d) { Row("checkmark", d.line, when(d.at)) { app.sheet = .review(r.id) } } else { Row("checkmark", d.line, "Open it on your Mac · \(when(d.at))") } }
      if let s = app.her.sleptAt { Hers("I last slept \(when(s)).", .body).padding(.vertical, 8)
        ForEach(app.her.changes) { c in Row("moon", c.text.isEmpty ? c.reason : c.text, c.undone ? "Undone. I leave it as it was." : c.text.isEmpty ? when(c.at) : c.reason, tone: c.undone ? .faint : .soft, end: { if !c.undone { Button("Undo") { Task { await app.ask("sleep.undo", ["changeId": .string(c.id)], done: "Undone.") } }.font(.footnote.weight(.semibold)).buttonStyle(.bordered).buttonBorderShape(.capsule).disabled(!app.ready) } }) } }
      if let m = app.her.memories { Quiet("I keep \(m) memories, all on your Mac.").padding(.vertical, 16) }
    }.padding(.horizontal, 20).padding(.bottom, 20) }.background(Color.sky.opacity(0.55).ignoresSafeArea())
    .confirmationDialog(closing.map { "Stop this: “\($0.line)”?" } ?? "", isPresented: .init { closing != nil } set: { if !$0 { closing = nil } }, titleVisibility: .visible) { if let e = closing { Button("Stop it", role: .destructive) { Task { await app.ask("errand.close", ["errandId": .string(e.id)]) } } } }
  }
  @ViewBuilder private func part(_ t: String, _ i: String, _ l: [Line], _ of: Int? = nil) -> some View { let all = max(l.count, of ?? 0); if all > 0 { Head("\(t) · \(all)"); ForEach(l) { Row(i, $0.line, $0.at.map { "Since \(when($0))" }) }; if all > l.count { Quiet("And \(all - l.count) more on your Mac.").padding(.vertical, 8) } } }
}

/// One yes, to exactly what is written here.
struct ApprovalSheet: View {
  let id: String; @Environment(App.self) private var app; @Environment(\.dismiss) private var dismiss
  @State private var kept: ApprovalCard?; @State private var busy = false; @State private var why: String?; @State private var said: Bool?
  /// Gone from her list while it was open: it is answered, and there is nothing left to hold.
  private var card: ApprovalCard? { app.her.approvals.first { $0.requestId == id } ?? (busy || !app.ready ? kept : nil) }
  private var over: String? { app.her.settled[id] }
  var body: some View {
    ScrollView { VStack(alignment: .leading, spacing: 18) {
      if over != nil || said != nil {
        Hers(said == true && over != "declined" ? "Done. Thank you, boss." : said == false ? "All right, I won’t." : "That’s already handled.").accessibilityIdentifier("handled")
        if said == nil, let over { Quiet(["approved": "It was approved.", "declined": "It was declined.", "expired": "It ran out before anyone answered."][over] ?? "It is not waiting any more.") }
        Button("Close") { dismiss() }.buttonStyle(Act(quiet: true))
      } else if let c = card {
        Quiet("TIA needs your yes"); Hers(c.title, .title).accessibilityIdentifier("approval-title")
        Quiet((c.from.map { "Asked from \($0). " } ?? "") + (c.expiresAt > 0 ? "It waits until \(Date(timeIntervalSince1970: c.expiresAt / 1000).formatted(date: .omitted, time: .shortened))." : ""))
        VStack(alignment: .leading, spacing: 0) { ForEach(Array(c.lines.enumerated()), id: \.offset) { _, l in VStack(alignment: .leading, spacing: 2) { if !l.1.isEmpty { Text(l.0.prefix(1).uppercased() + l.0.dropFirst()).font(.caption).foregroundStyle(Color.faint) }; Text(l.1.isEmpty ? l.0 : l.1).textSelection(.enabled) }.frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 10).overlay(alignment: .bottom) { Rectangle().fill(Color.hair).frame(height: 0.5) } } }.padding(.horizontal, 16).pane()
        if c.macOnly { Label("Answer this one on your Mac. It \(["send": "sends something", "delete": "deletes something", "spend": "spends money"][c.tier] ?? "is not on this phone’s list"), and that yes is only given there.", systemImage: "macbook").font(.subheadline).foregroundStyle(Color.soft) }
        else { Hold(busy ? "Asking your Mac…" : "Hold to approve") { answer(c, true) }.disabled(busy || !app.ready) }
        Button(c.macOnly ? "Decline it here" : "Not now, decline") { answer(c, false) }.buttonStyle(Act(quiet: true)).disabled(busy || !app.ready).accessibilityIdentifier("decline")
        if let why { Quiet(why, .bad) }; if !app.ready { Quiet(app.line.why ?? "The line to your Mac is not there now.", .warn) }
      } else { Hers("That’s already handled.") }
    }.padding(24) }.presentationBackground(.regularMaterial).onAppear { kept = card }
  }
  private func answer(_ c: ApprovalCard, _ yes: Bool) {
    guard !busy else { return }; busy = true; why = nil
    Task {
      defer { busy = false }; if yes, let no = await notHim("Approve: \(c.title)") { why = no; return }; guard let h = app.home else { return }
      let a = yes ? await h.approve(c) : await h.decline(c.requestId); if a.ok { said = yes; app.body.ripple() } else { why = a.reason ?? "Your Mac did not take that." }
    }
  }
}
