import AVKit
import PDFKit
import PhotosUI
import SwiftUI
import TIAKit
import WebKit

struct Library: View {
  @Environment(App.self) private var app; enum Part: String, CaseIterable { case gallery = "Gallery", files = "Files", results = "Results" }
  @State private var part = Part.gallery
  var body: some View {
    VStack(spacing: 10) {
      Title("Library").padding(.horizontal, 20)
      Picker("Library", selection: $part) { ForEach(Part.allCases, id: \.self) { Text($0.rawValue) } }.pickerStyle(.segmented).padding(.horizontal, 20)
      switch part { case .gallery: Gallery(); case .files: Files(); case .results: Results() }
    }.background(Color.sky.opacity(0.55).ignoresSafeArea())
  }
}
private struct Search: View {
  let hint: String; @Binding var text: String; var done: () -> Void = {}; @Environment(App.self) private var app; @FocusState private var on: Bool
  var body: some View { HStack { Image(systemName: "magnifyingglass").foregroundStyle(Color.faint); TextField(hint, text: $text).autocorrectionDisabled().textInputAutocapitalization(.never).submitLabel(.search).focused($on).onSubmit(done).accessibilityIdentifier("search"); if !text.isEmpty { Button { text = ""; done() } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Color.faint) }.accessibilityLabel("Clear") } }.padding(.horizontal, 14).frame(minHeight: 44).background(Color.fill, in: .capsule).onChange(of: on) { _, v in app.typing = v } }
}

private struct Gallery: View {
  @Environment(App.self) private var app; @State private var q = ""; @State private var pin = ""
  private let grid = [GridItem(.adaptive(minimum: 108), spacing: 3)]
  var body: some View {
    let w = app.wall
    ScrollView { LazyVStack(alignment: .leading, spacing: 8) {
      Shut(window: true)
      switch w.at {
      case .locked(let y, let pinned): Hers(y); if pinned { SecureField("PIN", text: $pin).keyboardType(.numberPad).padding(16).pane().accessibilityIdentifier("pin"); if let y = w.why { Quiet(y, .bad) }; Button("Open it") { let p = pin; pin = ""; Task { await w.unlock(p) } }.buttonStyle(Act()).disabled(!(4...8).contains(pin.count)) } else { Button("Look again") { Task { await w.load() } }.buttonStyle(Act(quiet: true)) }
      case .failed(let y): Quiet(y, .bad); Button("Look again") { Task { await w.load() } }.buttonStyle(Act(quiet: true))
      case .looking: ProgressView().frame(maxWidth: .infinity).padding(40)
      case .none: EmptyView()
      case .here:
        HStack(spacing: 8) { Search(hint: "Look for a picture", text: $q) { if q.isEmpty { w.plain() } else { Task { await w.find(q) } } }
          Button { w.randomize() } label: { Image(systemName: "shuffle").pill(w.shuffled != nil) }.accessibilityLabel("Randomize").accessibilityIdentifier("randomize"); if app.her.features.contains("gallery-add") { Button { app.sheet = .addPicture } label: { Image(systemName: "plus").pill() }.accessibilityLabel("Add a picture of yours") } }.buttonStyle(.plain)
        if let f = w.found { Head("\(f.count) found"); shots(f) } else if let s = w.shuffled { HStack { Head("Shuffled"); Spacer(); Button("By day") { w.plain() }.font(.footnote.weight(.semibold)) }; shots(s) }
        else { ForEach(w.days) { d in Head(day(d.id)); shots(d.shots) }; if w.days.isEmpty { Hers("Nothing here yet.") } }
      }
    }.padding(.horizontal, 14).padding(.bottom, 20) }.refreshable { await w.load() }.scrollDismissesKeyboard(.immediately).task(id: app.ready) { if app.ready { await w.load() } }
  }
  private func day(_ s: String) -> String { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX"); guard let d = f.date(from: s) else { return s }; return Calendar.current.isDateInToday(d) ? "Today" : Calendar.current.isDateInYesterday(d) ? "Yesterday" : d.formatted(.dateTime.weekday(.wide).month(.wide).day()) }
  private func shots(_ l: [Shot]) -> some View {
    LazyVGrid(columns: grid, spacing: 3) { ForEach(l) { s in let t = app.wall.thumbs[s.id]
      Button { app.sheet = .picture(t ?? s) } label: { Color.clear.aspectRatio(1, contentMode: .fit).overlay { Thumb(uri: t?.thumb) }.clipShape(.rect(cornerRadius: 8)).overlay(alignment: .bottomTrailing) { if s.seconds != nil { Image(systemName: "play.fill").font(.caption).foregroundStyle(.white).shadow(radius: 2).padding(7) } } }.buttonStyle(.plain).onAppear { app.wall.see(s.id) }.accessibilityLabel(t?.prompt ?? "Picture").accessibilityIdentifier("shot")
    } }
  }
}
/// The picture he opened, and its neighbours in the order he saw them: by a swipe, or by the arrows.
struct PictureSheet: View {
  let shot: Shot; @Environment(App.self) private var app; @State private var at: Shot?
  private var row: [Shot] { app.wall.found ?? app.wall.shuffled ?? app.wall.days.flatMap(\.shots) }
  private func next(_ by: Int) -> Shot? { let l = row; guard let i = l.firstIndex(where: { $0.id == (at ?? shot).id }), l.indices.contains(i + by) else { return nil }; return app.wall.thumbs[l[i + by].id] ?? l[i + by] }
  private func go(_ by: Int) { if let s = next(by) { app.wall.see(s.id); at = s } }
  var body: some View {
    let now = at ?? shot
    PictureView(shot: app.wall.thumbs[now.id] ?? now, before: next(-1) == nil ? nil : { go(-1) }, after: next(1) == nil ? nil : { go(1) }).id(now.id)
  }
}
/// One of the Gallery's, whole: it comes from the Mac when it is opened, and is not kept.
private struct PictureView: View {
  let shot: Shot, before: (() -> Void)?, after: (() -> Void)?; @Environment(App.self) private var app; @Environment(\.dismiss) private var dismiss
  @State private var image: UIImage?; @State private var player: AVQueuePlayer?; @State private var loop: AVPlayerLooper?; @State private var file: URL?; @State private var why: String?; @State private var about = ""; @State private var zoom = 1.0; @State private var whole = false; @State private var busy = false
  var body: some View {
    VStack(spacing: 14) {
      ZStack { if let player { VideoPlayer(player: player) } else if let image { Image(uiImage: image).resizable().scaledToFit().scaleEffect(zoom).gesture(MagnifyGesture().onChanged { zoom = max(1, $0.magnification) }.onEnded { _ in withAnimation(.snappy) { zoom = 1 } }).accessibilityLabel(shot.prompt ?? "Picture").accessibilityIdentifier("whole") } else { Thumb(uri: shot.thumb).aspectRatio(shot.ratio, contentMode: .fit).blur(radius: 6); if why == nil { ProgressView() } } }.frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(.rect)
        .simultaneousGesture(DragGesture(minimumDistance: 30).onEnded { g in guard zoom == 1, abs(g.translation.width) > 60, abs(g.translation.width) > 2 * abs(g.translation.height) else { return }; g.translation.width < 0 ? after?() : before?() })
        .overlay(alignment: .leading) { arrow("chevron.left", "The one before", before) }.overlay(alignment: .trailing) { arrow("chevron.right", "The next one", after) }
      VStack(alignment: .leading, spacing: 6) { if let p = shot.prompt { if whole { ScrollView { Text(p).font(.subheadline).frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled) }.frame(maxHeight: 260) } else { Text(p).font(.subheadline).lineLimit(3).frame(maxWidth: .infinity, alignment: .leading).onTapGesture { whole = p.count > 100 } } }; Quiet([shot.label, shot.at > 0 ? when(shot.at) : nil, about.isEmpty ? nil : about].compactMap { $0 }.joined(separator: " · ")); if let why { Quiet(why, .bad) } }.frame(maxWidth: .infinity, alignment: .leading)
      if shot.seconds == nil { HStack(spacing: 10) { Button("Make it move", systemImage: "play.rectangle") { app.make.from(shot, moving: true) }.buttonStyle(Act(quiet: true)); Button("Change it", systemImage: "paintbrush") { app.make.from(shot, moving: false) }.buttonStyle(Act(quiet: true)) }.disabled(!app.ready || app.her.composer == nil) }
      HStack(spacing: 10) {
        Button("Redo", systemImage: "arrow.clockwise") { redo() }.buttonStyle(Act()).disabled(busy || !app.ready).accessibilityIdentifier("redo")
        if let file { ShareLink(item: file) { Label("Share or save", systemImage: "square.and.arrow.up") }.buttonStyle(Act(quiet: true)) }
      }
    }.padding(20).presentationBackground(Color.sky).presentationDragIndicator(.visible).task { await load() }.onDisappear { player?.pause(); Pictures.drop(file) }
  }
  private func load() async {
    guard let h = app.home else { return }; let a = await h.send("gallery.open", ["id": .string(shot.id), "full": true])
    guard a.ok, let d = await h.fetch(a.result["url"].string) else { why = a.reason ?? "The larger one did not come over."; return }
    guard let u = Pictures.keep(d, as: a.result["name"].string ?? "picture") else { why = "This iPhone had no room for it."; return }; file = u; if a.result["whole"].bool == false { about = "a smaller copy; the whole one is on your Mac" }
    if shot.seconds != nil { let q = AVQueuePlayer(); loop = AVPlayerLooper(player: q, templateItem: AVPlayerItem(url: u)); q.isMuted = true; player = q; q.play() } else if let i = await Pictures.shown(d) { image = i } else { why = "This picture could not be shown here." }
  }
  @ViewBuilder private func arrow(_ i: String, _ name: String, _ go: (() -> Void)?) -> some View { if let go { Button(action: go) { Image(systemName: i).font(.subheadline.bold()).frame(width: 44, height: 44).glassEffect(.regular, in: .circle) }.buttonStyle(.plain).padding(4).accessibilityLabel(name) } }
  private func redo() { busy = true; Task { defer { busy = false }; guard let a = await app.home?.send("gallery.redo", ["id": .string(shot.id)]) else { return }; if a.ok || a.code == "retired" && a.result.has("prompt") { app.make.redo(a.result, why: a.ok ? nil : a.reason) } else { why = a.reason ?? "That cannot be done again." } } }
}
/// One of his own, into LocAI's Gallery. "It is in your Gallery" is said when the Mac has said so.
struct AddPicture: View {
  @Environment(App.self) private var app; @Environment(\.dismiss) private var dismiss; @State private var item: PhotosPickerItem?; @State private var pic: ReadyPicture?; @State private var small: UIImage?; @State private var note = ""; @State private var why: String?; @State private var busy = false; @State private var done = false
  var body: some View {
    ScrollView { VStack(alignment: .leading, spacing: 16) {
      Hers(done ? "It’s in your Gallery." : "One of yours, for the Gallery")
      if let small { Image(uiImage: small).resizable().scaledToFit().clipShape(.rect(cornerRadius: 18)) }
      if done { Button("Done") { dismiss() }.buttonStyle(Act()) } else {
        PhotosPicker(selection: $item, matching: .images) { Text(pic == nil ? "Choose a photo" : "Choose another") }.buttonStyle(Act(quiet: pic != nil))
        if pic != nil { TextField("Say something about it, if you like", text: $note, axis: .vertical).padding(14).pane(); Button(busy ? "Sending…" : "Add it") { add() }.buttonStyle(Act()).disabled(busy || !app.ready) }
        Quiet("Where and with what it was taken is cut out before it leaves this iPhone."); if let why { Quiet(why, .bad) }
      }
    }.padding(24) }.presentationBackground(Color.sky).onChange(of: item) { _, i in Task { why = nil; guard let d = try? await i?.loadTransferable(type: Data.self), let p = await Pictures.ready(d, longest: Pictures.forGallery) else { why = "That is not a picture this phone can read."; return }; pic = p; small = await Pictures.shown(p.data, longest: 1200) } }
  }
  private func add() {
    guard let pic, let h = app.home, !busy else { return }; busy = true; why = nil
    Task { defer { busy = false }; switch await h.give(pic, for: "gallery") { case .no(_, let r): why = r
      case .ok(let id, _): guard let id else { why = "Your Mac did not keep it."; return }; var b: [String: JSON] = ["picture": .string(id)]; let n = cut(note.trimmingCharacters(in: .whitespacesAndNewlines), TIAKit.Link.maxText); if !n.isEmpty { b["prompt"] = .string(n) }; let a = await h.send("gallery.add", .object(b)); if a.ok { done = true; await app.wall.load() } else { why = a.reason ?? "Your Mac did not take it." } } }
  }
}

private struct Files: View {
  @Environment(App.self) private var app; @State private var q = ""; @State private var files: [FileRow] = []; @State private var at = 0; @State private var folders = 1; @State private var more = 0; @State private var why: String?; @State private var inside = false; @State private var missed = false
  static let icon = ["pdf": "doc.richtext", "image": "photo", "text": "doc.text", "markdown": "doc.text", "word": "doc.text"]
  var body: some View {
    ScrollView { LazyVStack(alignment: .leading, spacing: 0) {
      Shut().padding(.bottom, 8); Search(hint: inside ? "A name, or what is in it" : "Look for a file", text: $q)
      if at == 0 { if app.ready { ProgressView().frame(maxWidth: .infinity).padding(40) } } else if let why { Quiet(why, .bad).padding(.vertical, 14) }
      else if folders == 0 { Quiet("There is no folder on your Shelf yet. Choose one on your Mac, in TIA › Abilities › Permissions & Sources; what is in it can be read here.").padding(.vertical, 14) }
      else { Head(q.isEmpty ? "Newest" : "\(files.count + more) found"); ForEach(files) { f in Row(Self.icon[f.kind] ?? "doc", f.name, [f.inside ? "Your words are in it" : nil, f.folder, ByteCountFormatter.string(fromByteCount: Int64(f.size), countStyle: .file), when(f.at)].compactMap { $0 }.joined(separator: " · ")) { app.sheet = .file(f) }.accessibilityIdentifier("file") }
        if files.isEmpty { Quiet(q.isEmpty ? "Your Shelf’s folders hold nothing I can read." : missed ? "Nothing is called that. Spotlight did not answer, so I looked by name only." : inside ? "Nothing on your Shelf is called that or has it inside." : "Nothing on your Shelf is called that.").padding(.vertical, 14) }; if more > 0 { Quiet("\(more) more. Say more of the name to find one.").padding(.vertical, 12) } }
    }.padding(.horizontal, 20).padding(.bottom, 20) }.scrollDismissesKeyboard(.immediately)
    .task(id: "\(app.ready)\(q)") { guard app.ready else { return }; if !q.isEmpty { try? await Task.sleep(for: .milliseconds(250)); if Task.isCancelled { return } }; await look() }
  }
  private func look() async {
    guard let a = await app.home?.send("file.find", ["query": .string(cut(q.trimmingCharacters(in: .whitespaces), 200)), "limit": 40]), !Task.isCancelled else { return }
    at += 1; why = a.ok ? nil : a.reason ?? "Your Mac did not answer."; guard a.ok else { return }; let r = a.result
    files = r["files"].array.compactMap { f in f["fileId"].string.map { FileRow(id: $0, name: f["name"].string ?? "", folder: f["folder"].string ?? "", size: f["size"].int ?? 0, at: f["modifiedAt"].double ?? 0, kind: f["kind"].string ?? "other", inside: f["matchedBy"].string == "spotlight") } }
    folders = r["folders"].int ?? 0; more = r["more"].int ?? 0; inside = r["may"]["spotlight"].bool ?? false; missed = r["spotlightMissed"].bool ?? false
  }
}
/// One file, to read. Its bytes come once and go when it closes, unless he shares or saves it.
struct Reader: View {
  let name: String, about: String, open: JSON; @Environment(App.self) private var app; @Environment(\.dismiss) private var dismiss
  private enum Seen { case getting, failed(String), text(String), marked(String), image(UIImage), pdf(PDFDocument), other }
  @State private var seen = Seen.getting; @State private var file: URL?
  var body: some View {
    NavigationStack { Group {
      switch seen {
      case .getting: ProgressView("Getting it from your Mac…").frame(maxWidth: .infinity, maxHeight: .infinity)
      case .failed(let w): VStack(spacing: 16) { Quiet(w, .bad); Button("Try again") { Task { await load() } }.buttonStyle(Act(quiet: true)) }.padding(24)
      case .text(let t): ScrollView { Text(t).font(.system(.footnote, design: .monospaced)).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading).padding(20) }
      case .marked(let t): ScrollView { Words(t).frame(maxWidth: .infinity, alignment: .leading).padding(20) }.accessibilityIdentifier("reader")
      case .image(let i): ScrollView([.horizontal, .vertical]) { Image(uiImage: i).resizable().scaledToFit().containerRelativeFrame([.horizontal]) }
      case .pdf(let d): PDFPages(doc: d).ignoresSafeArea(edges: .bottom)
      case .other: VStack(spacing: 10) { Hers("I can’t show this kind here."); Quiet("Share it to open it in another app.") }.padding(24)
      }
    }.background(Color.sky).navigationTitle(name).navigationSubtitle(about).navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done", systemImage: "xmark") { dismiss() } }; if let file { ToolbarItem(placement: .primaryAction) { ShareLink(item: file) } } } }
    .task { await load() }.onDisappear { Pictures.drop(file) }
  }
  private func load() async {
    seen = .getting; guard let h = app.home else { return }; let a = await h.send("file.open", open)
    guard a.ok, let d = await h.fetch(a.result["url"].string) else { seen = .failed(a.reason ?? "The file did not come over."); return }
    Pictures.drop(file); file = Pictures.keep(d, as: a.result["name"].string ?? name)
    func text() -> String { let t = String(decoding: d, as: UTF8.self); return t.count > 300_000 ? t.prefix(300_000) + "\n\n… It is longer than this. Share it to read the rest." : t }
    switch a.result["as"].string {
    case "markdown": seen = .marked(text())
    case "text": seen = .text(text())
    case "image": if let i = await Pictures.shown(d) { seen = .image(i) } else { seen = .other }
    case "pdf": if let p = PDFDocument(data: d) { seen = .pdf(p) } else { seen = .other }
    default: seen = .other
    }
  }
}
private struct PDFPages: UIViewRepresentable { let doc: PDFDocument; func makeUIView(context: Context) -> PDFView { let v = PDFView(); v.autoScales = true; v.backgroundColor = .clear; v.document = doc; return v }; func updateUIView(_ v: PDFView, context: Context) {} }

extension Review { func run(file: String? = nil) -> JSON { var r: [String: JSON] = ["jobId": .string(jobId), "artifactId": .string(artifactId), "revision": .int(revision), "contentHash": .string(contentHash)]; if let file { r["file"] = .string(file) }; return .object(r) } }
private let kinds: [String: (String, String)] = ["interactive-web": ("play.rectangle", "Something to use"), "document": ("doc", "Files"), "code": ("chevron.left.forwardslash.chevron.right", "Code"), "answer": ("text.quote", "An answer")]
private struct Results: View {
  @Environment(App.self) private var app
  var body: some View {
    let all = app.her.reviews, wait = all.filter(\.canAccept), over = all.filter { $0.settled != nil && !$0.canAccept }, rest = all.filter { $0.settled == nil && !$0.canAccept }
    ScrollView { LazyVStack(alignment: .leading, spacing: 0) {
      Shut(window: true)
      if wait.isEmpty { Hers("Nothing waits for your word, boss.").padding(.vertical, 14) } else { Head("For you to judge"); ForEach(wait) { row($0) } }
      if !rest.isEmpty { Head("Others"); ForEach(rest) { row($0) } }; if !over.isEmpty { Head("Finished on your Mac"); ForEach(over) { row($0) } }
    }.padding(.horizontal, 20).padding(.bottom, 20) }
  }
  private func row(_ r: Review) -> some View { Row(kinds[r.kind]?.0 ?? "doc", r.title, "\(kinds[r.kind]?.1 ?? "") · \(checks(r))\(r.settled.map { " · \($0.capitalized)" } ?? "")", tone: r.canAccept ? .warn : .soft) { app.sheet = .review(r.id) }.accessibilityIdentifier("result") }
}
private func checks(_ r: Review) -> String { r.of > 0 ? "\(r.passed) of \(r.of) checks passed" : "Not checked" }
struct ReviewSheet: View {
  let id: String; @Environment(App.self) private var app; @Environment(\.dismiss) private var dismiss; @State private var kept: Review?; @State private var busy = false; @State private var done = false; @State private var why: String?; @State private var page: Review?; @State private var file: String?
  var body: some View {
    let now = app.her.reviews.first { $0.id == id }, r = kept ?? now, moved = !done && kept != nil && now == nil
    ScrollView { VStack(alignment: .leading, spacing: 14) {
      if let r {
        Hers(r.title, .title); if done { Hers("Accepted. Thank you, boss.").accessibilityIdentifier("accepted") }; Text(r.line).foregroundStyle(Color.soft)
        if moved { Quiet("The job has gone on since you opened this. Close it and look at the new one before you judge it.", .warn) }
        VStack(spacing: 0) { Row(r.of > 0 && r.passed == r.of ? "checkmark.circle" : "gauge.medium", checks(r), r.notes.prefix(4).joined(separator: " · "), tone: r.of > 0 && r.passed == r.of ? .good : .warn); ForEach(r.workers, id: \.self) { Row("person", $0) }; Row("dollarsign.circle", usd(r.spentUsd) + (r.spendOpen ? ", and a part whose price is not settled" : ""), "What it cost") }
        switch r.kind {
        case "interactive-web": Button("Try it here", systemImage: "play.fill") { page = r }.buttonStyle(Act(quiet: true)).disabled(moved || !app.ready).accessibilityIdentifier("try")
        case "answer": Words(r.text ?? "").padding(16).pane(); if r.cut { Quiet("The rest of it is on your Mac.") }
        case "document": ForEach(r.files, id: \.self) { f in Row("doc", f, "Look at it here") { file = f } }
        default: Quiet("\(r.files.count) files changed. The lines themselves are read at your Mac.")
        }
        if let why { Quiet(why, .bad) }
        if !done, !moved, HerState.mayAccept(now ?? r) { Button(busy ? "Asking your Mac…" : "Accept", systemImage: "checkmark") { accept(r) }.buttonStyle(Act()).disabled(busy || !app.ready).accessibilityIdentifier("accept"); Quiet("Revise or reject it on your Mac.") }
        else if !done, r.canAccept { Label(r.kind == "code" ? "Accept code on your Mac. It can go on to a pull request from there." : "Accept it on your Mac: it is longer than what is shown here.", systemImage: "macbook").font(.subheadline).foregroundStyle(Color.soft) }
      } else { Hers("That result isn’t here any more, boss.") }
    }.padding(24) }.presentationBackground(Color.sky).presentationDragIndicator(.visible).onAppear { if kept == nil { kept = now } }
    .fullScreenCover(item: $page) { SealedPage(card: $0) }.sheet(item: .init { file.map { Named(id: $0) } } set: { file = $0?.id }) { f in if let r { Reader(name: f.id, about: r.title, open: ["run": r.run(file: f.id)]) } }
  }
  private struct Named: Identifiable { let id: String }
  private func accept(_ r: Review) { busy = true; why = nil; Task { defer { busy = false }; guard let h = app.home else { return }; var b = r.run().object; b["action"] = "accept"; let a = await h.send("verdict", .object(b)); if a.ok { done = true; app.body.ripple() } else { why = a.reason ?? "Your Mac did not take that." } } }
}

/// A finished page, where it reaches nothing: no network, no storage that lasts, nothing of this app. Its bytes are fetched by the app and handed to it under an address of its own.
struct SealedPage: View {
  let card: Review; @Environment(App.self) private var app; @Environment(\.dismiss) private var dismiss; @State private var got: (data: Data, policy: String?)?; @State private var why: String?; @State private var round = 0; @State private var again = 0
  var body: some View {
    NavigationStack { Group { if let got { Sealed(data: got.data, policy: got.policy).id(round).ignoresSafeArea(edges: .bottom).accessibilityIdentifier("sealed") } else if let why { VStack(spacing: 16) { Quiet(why, .bad); Button("Try again") { self.why = nil; again += 1 }.buttonStyle(Act(quiet: true)).accessibilityIdentifier("page-again") }.padding(24) } else { ProgressView("Getting it from your Mac…") } }.frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.sky)
      .navigationTitle(card.title).navigationSubtitle("Sealed: it reaches nothing").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } }; ToolbarItem(placement: .primaryAction) { Button("Start it again", systemImage: "arrow.clockwise") { round += 1 } } } }
    .task(id: again) { guard got == nil, let h = app.home, let w = app.wire else { return }; let a = await h.send("file.open", ["run": card.run()]); if a.ok, let u = a.result["url"].string, let p = await w.page(u) { got = p } else { why = a.reason ?? "Your Mac did not give it." } }
  }
}
private struct Sealed: UIViewRepresentable {
  let data: Data, policy: String?
  static let deny = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; frame-src 'none'; webrtc 'block'; sandbox allow-scripts allow-forms"
  final class Hand: NSObject, WKURLSchemeHandler, WKNavigationDelegate, WKUIDelegate {
    func webView(_ v: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy f: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision { .deny }
    let data: Data, policy: String; init(_ d: Data, _ p: String) { data = d; policy = p }
    func webView(_ v: WKWebView, start t: any WKURLSchemeTask) {
      guard let u = t.request.url, u.path() == "/", let r = HTTPURLResponse(url: u, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": policy, "Referrer-Policy": "no-referrer", "X-DNS-Prefetch-Control": "off", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), clipboard-read=(), clipboard-write=()"]) else { t.didFailWithError(URLError(.cancelled)); return }
      t.didReceive(r); t.didReceive(data); t.didFinish()
    }
    func webView(_ v: WKWebView, stop t: any WKURLSchemeTask) {}
    private var began = false
    /// It opens once and goes nowhere: not even to itself again.
    func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy { if !began, a.request.url?.scheme == "sealed" { began = true; return .allow }; return .cancel }
  }
  func makeCoordinator() -> Hand { Hand(data, policy.map { "\($0), \(Self.deny)" } ?? Self.deny) }   // two policies: a page must please both
  func makeUIView(context: Context) -> WKWebView {
    let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.setURLSchemeHandler(context.coordinator, forURLScheme: "sealed"); c.allowsInlineMediaPlayback = true; c.preferences.javaScriptCanOpenWindowsAutomatically = false
    let v = WKWebView(frame: .zero, configuration: c); v.navigationDelegate = context.coordinator; v.uiDelegate = context.coordinator; v.isOpaque = false; v.backgroundColor = .clear
    // Under the policy, a second wall: nothing with a network address is ever loaded. The page is opened only once this stands.
    let rules = #"[{"trigger":{"url-filter":"^(https?|wss?|ftp|file):"},"action":{"type":"block"}}]"#
    WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "sealed", encodedContentRuleList: rules) { l, _ in guard let l else { return }; c.userContentController.add(l); v.configuration.userContentController.add(l); v.load(URLRequest(url: URL(string: "sealed://page/")!)) }
    return v
  }
  func updateUIView(_ v: WKWebView, context: Context) {}
}
