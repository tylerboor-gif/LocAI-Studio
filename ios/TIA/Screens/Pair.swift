import SwiftUI
import TIAKit

struct PairScreen: View {
  @Environment(App.self) private var app
  @State private var address = ""; @State private var code = ""; @State private var why: String?; @State private var busy = false; @State private var wait: PendingPair?; @State private var key: PhoneKey?; @State private var home: HomeAddress?
  @State private var name = UIDevice.current.name
  var body: some View {
    GeometryReader { g in ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        Spacer(minLength: g.size.height * 0.42)
        if let w = wait { words(w) } else { ask }
        if let why { Quiet(why, .bad).accessibilityIdentifier("why") }
      }.padding(.horizontal, 24).padding(.bottom, 24)
    }.scrollDismissesKeyboard(.interactively) }
  }
  @ViewBuilder private var ask: some View {
    Hers("Hello, boss. Let’s find your Mac.")
    Quiet("On your Mac, open LocAI: TIA › Settings › System & Remote, and press Pair a phone. Tailscale must be on, on both.")
    VStack(spacing: 0) {
      TextField("Address, like mac.tail1234.ts.net", text: $address).keyboardType(.URL).textContentType(.URL).accessibilityIdentifier("address").padding(16)
      Rectangle().fill(Color.hair).frame(height: 0.5)
      TextField("The 8-letter code", text: $code).textInputAutocapitalization(.characters).font(.body.monospaced()).accessibilityIdentifier("code").padding(16).onSubmit(go)
      Rectangle().fill(Color.hair).frame(height: 0.5)
      TextField("What your Mac calls this phone", text: $name).accessibilityIdentifier("name").padding(16)
    }.autocorrectionDisabled().textInputAutocapitalization(.never).pane()
    Button(busy ? "Asking your Mac…" : "Pair", action: go).buttonStyle(Act()).disabled(busy || address.isEmpty || Pairing.clean(code).count != 8).accessibilityIdentifier("pair")
    Quiet("The key is made in this iPhone and never leaves it. No provider key ever comes here.")
  }
  @ViewBuilder private func words(_ w: PendingPair) -> some View {
    Hers("Do these three words stand on your Mac too?")
    HStack(spacing: 10) { ForEach(w.words, id: \.self) { Text($0).font(.system(.title3, design: .serif).weight(.semibold)).minimumScaleFactor(0.6).lineLimit(1).frame(maxWidth: .infinity, minHeight: 58).pane(16) } }.accessibilityElement(children: .combine).accessibilityIdentifier("words")
    Quiet("If they do, press “They match” on your Mac. This phone goes on by itself.")
    Button("They’re different") { let h = home; Task { if let h { await Pairing(http: HomeWire(h)).cancel(w) } }; wait = nil; key = nil; why = "Stopped here. If your Mac still shows this phone, press “They differ” there too, then start a new code." }.buttonStyle(Act(quiet: true))
      .task(id: w.id) { await watch(w) }
  }
  private var called: String { let n = cut(name.trimmingCharacters(in: .whitespacesAndNewlines), 40); return n.isEmpty ? "iPhone" : n }
  private func go() {
    guard !busy else { return }; why = nil; guard let h = HomeAddress(address) else { why = "That is not a Tailscale address. It ends in .ts.net, and your Mac shows it beside the code."; return }
    busy = true
    Task { defer { busy = false }; do { let k = try PhoneKey.make(); let p = try await Pairing(http: HomeWire(h)).begin(code: code, name: called, key: k); key = k; home = h; wait = p } catch { why = (error as? PairError)?.message ?? "This iPhone could not make its key." } }
  }
  private func watch(_ w: PendingPair) async {
    guard let h = home, let k = key else { return }; let p = Pairing(http: HomeWire(h))
    while !Task.isCancelled {
      let a = await p.answer(w); if Task.isCancelled { return }   // he said they are different
      switch a {
      case .paired: do { try app.finish(w, address: h, name: called, key: k) } catch { why = (error as? PairError)?.message; wait = nil }; return
      case .refused: wait = nil; why = "Your Mac did not let this phone in. Start a new code there."; return
      case .offline: why = "Your Mac does not answer. This goes on when it does."   // it may have said yes: only its own word ends this
      case .waiting: why = nil; if nowMs() > w.until { wait = nil; why = "The code ran out. Start a new one on your Mac."; return }
      }
      try? await Task.sleep(for: .seconds(1))
    }
  }
}
