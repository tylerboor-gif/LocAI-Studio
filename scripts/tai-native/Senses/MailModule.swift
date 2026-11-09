// LocAI v6.8.6.4 Gate 7 — module "mail" in LocAI Senses.app: read the owner's mail through the MAIL APP on this Mac
// (Apple automation), not a provider API: no Google developer setup, and mail never leaves the Mac to reach TAI.
// READ ONLY (house rule 6): every script below only gets properties. Nothing is sent, moved, flagged, marked read or
// deleted, and Mail is never opened by LocAI (a closed Mail app is reported, not launched).
//   accounts  the Mail accounts as KINDS (icloud, gmail, other), whether Mail has each enabled, and a display name. No
//             message is touched. Gmail appears here as soon as the owner adds it to the Mail app: no LocAI update.
//   list      inbox messages (sender, subject, date, unread) of the switched-on account kinds only: recent, unread, or a
//             search by sender or subject. The launcher's consent ledger fills `accounts` with exactly the kinds the owner
//             switched on and refuses any other; this module checks again and never reads another kind.
//   message   one message's text, for a summary the owner asked for. Bodies are untrusted data: LocAI wraps them as data,
//             never instructions, and they follow the standing egress rules (nothing new leaves the Mac).
// v6.8.6.6 Gate 2b (R64-07): every account has its own identity, Mail's `id of account` (stable across reordering and
// renaming). The owner switches on individual accounts (`acct:<id>`); a legacy kind grant (`icloud`, `gmail`) still reads
// an account of that kind only while it is the ONLY enabled account of that kind (several Gmail accounts: none is read
// until the owner picks which; the list reports `ambiguous-gmail`). Message references are `<account id>/<message id>`,
// so reordering accounts can never make a reference resolve to another account; an old index reference is refused.
// VERIFY on the owner's Mac (macOS 26, Mail 16): `id of account` is a stable UUID string; `account type` of an iCloud account stringifies as "iCloud"; Gmail is
// an IMAP account whose server is imap.gmail.com; message 1 of INBOX is the newest (the list is re-sorted by date anyway).
import AppKit
import Foundation

let MAIL_BUNDLE_ID = "com.apple.mail"
let MAIL_KINDS = ["icloud", "gmail"]

/// The kind of a Mail account from its type, server and address (no network, no guess beyond these three).
func mailAccountKind(type: String, server: String, address: String) -> String {
    let t = type.lowercased(), s = server.lowercased(), a = address.lowercased()
    if t.contains("icloud") || s.hasSuffix("mail.me.com") || a.hasSuffix("@icloud.com") || a.hasSuffix("@me.com") || a.hasSuffix("@mac.com") { return "icloud" }
    if s.contains("gmail.com") || s.contains("googlemail.com") || a.hasSuffix("@gmail.com") || a.hasSuffix("@googlemail.com") { return "gmail" }
    return "other"
}
/// Which accounts a grant list allows: explicit `acct:<id>` entries, and a legacy kind only when exactly one enabled
/// account has that kind. Unsupported kinds are never read. Also returns the kinds a legacy grant could not resolve.
func mailAllowed(_ all: [MailModule.Account], grants: [String]) -> (allowed: [MailModule.Account], ambiguous: [String]) {
    let ids = Set(grants.filter { $0.hasPrefix("acct:") }.map { String($0.dropFirst(5)) })
    let kinds = Set(grants.filter { MAIL_KINDS.contains($0) })
    var ambiguous: [String] = []
    for k in kinds where all.filter({ $0.kind == k && $0.enabled }).count > 1 { ambiguous.append(k) }
    let allowed = all.filter { a in
        guard MAIL_KINDS.contains(a.kind), a.enabled else { return false }
        if ids.contains(a.accountId) { return true }
        return kinds.contains(a.kind) && !ambiguous.contains(a.kind)
    }
    return (allowed, ambiguous.sorted())
}
/// An AppleScript string literal.
/// How many of an inbox's newest messages an unread read looks through (a recent read looks at three times its limit).
/// Seconds of the 30 s deadline the property reads may use; a later property is skipped, never started late.
let MAIL_READ_BUDGET_S = 24.0
/// Receipt rows carry numbers and the stage name only: no account id, name or address.
func mailNumbersOnly(_ r: [String: Any]) -> [String: Any] { r.filter { $0.value is Int || $0.key == "stage" || $0.key == "kind" || $0.key == "skipped" } }
let MAIL_UNREAD_WINDOW = 30   // capped at 30 until a probe shows 60 is affordable (Gmail, 30,298 messages: ~4-5 s per property)

func appleScriptLiteral(_ s: String) -> String { "\"" + s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\"" }

final class MailModule: BrokerModule {
    let id = "mail"
    let version = "1"

    private var mailOpen: Bool { !NSRunningApplication.runningApplications(withBundleIdentifier: MAIL_BUNDLE_ID).isEmpty }

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["accounts", "list", "count", "timing", "message"], "readiness": "ready", "readinessReason": "",
         "permission": ["automation": "asked-on-first-use"], "osGating": ["minimum": "26.0"], "writes": "none", "mailOpen": mailOpen, "staleDropped": staleDropped,
         "limits": ["uninterruptible": "an Apple event already sent to Mail cannot be recalled; a timed-out call is answered at once, its result discarded, and queued calls that are cancelled or expired never start"]]
    }

    /// Run one read-only script. -1743 is macOS refusing Automation for LocAI Senses.
    /// The AppleScript error NUMBER of the last failed run (0 = none): carried into accountResults, receipt and probe.
    private var lastErr = 0
    private func run(_ source: String) -> (NSAppleEventDescriptor?, code: String?, message: String?) {
        lastErr = 0
        var err: NSDictionary?
        guard let script = NSAppleScript(source: source) else { return (nil, "script", "LocAI could not prepare its Mail read.") }
        let out = script.executeAndReturnError(&err)
        if let err {
            let n = err[NSAppleScript.errorNumber] as? Int ?? 0
            lastErr = n
            if n == -1743 || n == -1744 { return (nil, "permission", "macOS has not allowed LocAI Senses to read Mail. Allow it in System Settings › Privacy & Security › Automation › LocAI Senses › Mail.") }
            if n == -600 { return (nil, "mail-not-open", "Mail isn't open. Open the Mail app and ask again.") }
            return (nil, "mail-error", "Mail could not answer (\(n)).")
        }
        return (out, nil, nil)
    }
    private func items(_ d: NSAppleEventDescriptor?) -> [NSAppleEventDescriptor] {
        guard let d, d.numberOfItems > 0 else { return [] }
        return (1...d.numberOfItems).compactMap { d.atIndex($0) }
    }
    private func str(_ d: NSAppleEventDescriptor?) -> String { d?.stringValue ?? "" }

    struct Account { let index: Int; let accountId: String; let name: String; let kind: String; let enabled: Bool }
    private func accounts() -> ([Account], String?, String?) {
        let src = """
        tell application "Mail"
          set out to {}
          repeat with a in every account
            set t to ""
            try
              set t to (account type of a) as string
            end try
            set sv to ""
            try
              set sv to (server name of a) as string
            end try
            set em to ""
            try
              set em to (item 1 of (email addresses of a)) as string
            end try
            set en to true
            try
              set en to (enabled of a)
            end try
            set ai to ""
            try
              set ai to (id of a) as string
            end try
            set out to out & {{(name of a) as string, t, sv, em, en, ai}}
          end repeat
          return out
        end tell
        """
        let (d, code, message) = run(src)
        if let code { return ([], code, message) }
        let rows = items(d).enumerated().map { i, row -> Account in
            let f = items(row)
            return Account(index: i + 1, accountId: str(f[safe: 5]), name: str(f[safe: 0]), kind: mailAccountKind(type: str(f[safe: 1]), server: str(f[safe: 2]), address: str(f[safe: 3])), enabled: f[safe: 4]?.booleanValue ?? true)
        }
        return (rows.filter { !$0.accountId.isEmpty }, nil, nil)   // an account without an id is never read
    }

    func shutdown() {}   // nothing held between calls

    /// v6.8.6.6 (ready-a `mail-reader` BROKER_EXITED): Mail's AppleScript can take seconds. Run on the main thread, a read
    /// longer than the launcher's 3.5 s heartbeat limit made it restart LocAI Senses mid-read. Scripts now run one at a time
    /// on this serial queue, and every answer goes back to the main queue, where the broker's frames are sent.
    private let scriptQueue = DispatchQueue(label: "locai.senses.mail", qos: .userInitiated)

    /// The call as seen from the script queue: finish and fail hop to the main queue.
    struct MainCall {
        let call: BrokerCall
        var op: String { call.op }
        var args: [String: Any] { call.args }
        func finish(_ result: [String: Any], receiptExtra: [String: Any] = [:]) { DispatchQueue.main.async { call.finish(result, receiptExtra: receiptExtra) } }
        func fail(_ code: String, _ message: String, _ resultClass: BrokerResultClass = .error) { DispatchQueue.main.async { call.fail(code, message, resultClass) } }
    }

    /// v6.8.6.6 final corrective (stale work): an Apple event already sent to Mail cannot be recalled, so a script that is
    /// running when its call times out or is cancelled runs to its end and its result is discarded (the broker has already
    /// answered the call). What CAN be stopped is work that has not started: every queued call checks, before each script,
    /// that it is still wanted, and drops itself if not. `staleDropped` counts those (a number, never content).
    private let counters = NSLock()
    private var staleDroppedCount = 0
    var staleDropped: Int { counters.lock(); defer { counters.unlock() }; return staleDroppedCount }
    private func noteStale() { counters.lock(); staleDroppedCount += 1; counters.unlock() }
    private func staleReason(_ c: BrokerCall) -> String? {
        if c.cancelled { return "cancelled" }
        if c.deadlineMs > 0 && brokerNowMs() > c.deadlineMs { return "deadline" }
        return nil
    }
    private func ms(since t: Date) -> Int { Int(Date().timeIntervalSince(t) * 1000) }

    func invoke(_ call: BrokerCall) {
        guard mailOpen else { call.fail("mail-not-open", "Mail isn't open. Open the Mail app and ask again; LocAI doesn't open it for you.", .unavailable); return }
        let main = MainCall(call: call)
        let queuedAt = Date()
        scriptQueue.async { [weak self] in
            guard let self else { main.fail("unavailable", "LocAI Senses is stopping.", .unavailable); return }
            if self.staleReason(call) != nil { self.noteStale(); return }   // queued behind slow work and no longer wanted: never start it
            self.serve(main, queueWaitMs: self.ms(since: queuedAt))
        }
    }

    /// A script that could not do its job answers with ONE string (never zeros): the identity check and the mailbox lookup
    /// below use it. Real answers always have two or more items.
    private func statusOf(_ d: NSAppleEventDescriptor?) -> String? {
        let parts = items(d)
        guard parts.count == 1, let s = parts[0].stringValue, !s.isEmpty else { return nil }
        return s
    }
    /// v6.8.6.6 final corrective: the account is found by its own id (never by display name, so two accounts sharing a
    /// name cannot be confused), refused if the id matches none or several, and its id is checked again before use.
    private func accountLookup(_ accountId: String) -> String {
        let lit = appleScriptLiteral(accountId)
        return """
          set hits to (every account whose id is \(lit))
          if (count of hits) is 0 then return {"identity-missing"}
          if (count of hits) > 1 then return {"identity-ambiguous"}
          set a to item 1 of hits
          if ((id of a) as string) is not \(lit) then return {"identity-mismatch"}
          set mb to missing value
          try
            set mb to mailbox "INBOX" of a
          end try
          if mb is missing value then return {"mailbox-unresolved"}
        """
    }

    private func serve(_ call: MainCall, queueWaitMs: Int) {
        switch call.op {
        case "accounts":
            let (rows, code, message) = accounts()
            if let code { call.fail(code, message ?? "Mail could not answer.", code == "permission" ? .denied : .unavailable); return }
            let out: [[String: Any]] = rows.map { ["id": "acct:\($0.accountId)", "kind": $0.kind, "name": $0.name, "enabled": $0.enabled, "supported": MAIL_KINDS.contains($0.kind)] }
            call.finish(["accounts": out], receiptExtra: ["count": rows.count])
        case "list":
            let grants = (call.args["accounts"] as? [String]) ?? []
            guard !grants.isEmpty else { call.fail("consent", "No Mail account is switched on for TAI.", .refused); return }
            let mode = (call.args["mode"] as? String).flatMap { ["recent", "unread", "search"].contains($0) ? $0 : nil } ?? "recent"
            let limit = max(1, min((call.args["limit"] as? Int) ?? 10, 25))
            let sender = (call.args["sender"] as? String).map { String($0.prefix(80)) } ?? ""
            let subject = (call.args["subject"] as? String).map { String($0.prefix(80)) } ?? ""
            // The owner's scope, carried from the question: one account kind ("my iCloud inbox") and/or a date range ("today").
            let onlyKind = (call.args["kind"] as? String).flatMap { MAIL_KINDS.contains($0) ? $0 : nil }
            let since = (call.args["since"] as? String).flatMap { parseISODate($0) }
            let until = (call.args["until"] as? String).flatMap { parseISODate($0) }
            if mode == "search" && sender.isEmpty && subject.isEmpty { call.fail("invalid", "A mail search needs a sender or a subject.", .invalid); return }
            let startedAt = Date()
            let (all, code, message) = accounts()
            if let code { call.fail(code, message ?? "Mail could not answer.", code == "permission" ? .denied : .unavailable); return }
            let accountsMs = ms(since: startedAt)
            let (allowed, ambiguous) = mailAllowed(all, grants: grants)
            let chosen = allowed.filter { onlyKind == nil || $0.kind == onlyKind }
            // No authorized account for what was asked is a refusal, never an empty answer.
            if chosen.isEmpty {
                let what = onlyKind.map { $0 == "icloud" ? "iCloud" : "Gmail" } ?? "Mail"
                call.fail("no-authorized-account", ambiguous.isEmpty ? "No \(what) account is switched on for TAI, so I didn't read anything." : "More than one \(what) account exists and none is chosen for TAI, so I didn't read anything.", .refused); return
            }
            var filter = ""
            if mode == "search" {
                var parts: [String] = []
                if !sender.isEmpty { parts.append("sender contains \(appleScriptLiteral(sender))") }
                if !subject.isEmpty { parts.append("subject contains \(appleScriptLiteral(subject))") }
                filter = " whose " + parts.joined(separator: " and ")
            }
            var messages: [[String: Any]] = [], unread = 0, matched = 0, resolveMs = 0, fetchMs = 0
            var failures: [String] = ambiguous.map { "ambiguous-\($0)" }
            var results: [[String: Any]] = [], windowExhausted = false, stoppedBy: String? = nil
            let dated = since != nil || until != nil
            for a in chosen {
                if let why = staleReason(call.call) { noteStale(); stoppedBy = why; break }   // do not start the next account for a call nobody waits for
                var row: [String: Any] = ["accountId": "acct:\(a.accountId)", "kind": a.kind, "name": a.name]
                var inboxUnread = 0, inboxCount = 0
                let stageNote = { (stage: String) in row["stage"] = stage; row["errorNumber"] = self.lastErr }
                // The fetch: identity and mailbox are resolved inside the same script, which also returns the unread and message counts.
                let fetchStart = Date()
                if mode != "search" {
                    // v6.8.6.6 (mail-reader DEADLINE, 16.5 s): only the newest window of the inbox, one Apple event per property.
                    let window = mode == "unread" ? MAIL_UNREAD_WINDOW : (dated ? MAIL_UNREAD_WINDOW : limit * 3)
                    // v6.8.6.6 third corrective (measured on Ty's Mac): `set rng to messages 1 thru k` then `id of rng` fails -1728. One
                    // statement per property straight from Mail works; the first carries the counts so a big inbox pays for nothing extra.
                    let headSrc = """
                    tell application "Mail"
                    \(accountLookup(a.accountId))
                      set uc to unread count of mb
                      set n to count of messages of mb
                      set k to n
                      if k > \(window) then set k to \(window)
                      if k < 1 then return {uc, n, 0, {}}
                      set x to id of messages 1 thru k of mb
                      return {uc, n, k, x}
                    end tell
                    """
                    let (d, fcode, _) = run(headSrc)
                    row["idMs"] = ms(since: fetchStart)
                    if let fcode { fetchMs += ms(since: fetchStart); failures.append(fcode); row["status"] = fcode; stageNote("id"); results.append(row); continue }
                    if let st = statusOf(d) { fetchMs += ms(since: fetchStart); failures.append(st); row["status"] = st; stageNote("id"); results.append(row); continue }
                    let hp = items(d)
                    inboxUnread = Int(hp[safe: 0]?.int32Value ?? 0); inboxCount = Int(hp[safe: 1]?.int32Value ?? 0)
                    let k = Int(hp[safe: 2]?.int32Value ?? 0)
                    var cols: [String: [NSAppleEventDescriptor]] = ["id": items(hp[safe: 3])]
                    var lastMs = row["idMs"] as? Int ?? 0, failedStage: String? = nil
                    for prop in ["date received", "subject", "sender", "read status"] where k > 0 {
                        // A stage that would not finish inside the deadline is not started: the rows keep what was read.
                        if Date().timeIntervalSince(startedAt) + Double(lastMs) / 1000 > MAIL_READ_BUDGET_S { failedStage = prop; row["skipped"] = "deadline"; break }
                        let t0 = Date()
                        let (pd, pcode, _) = run("tell application \"Mail\"\n\(accountLookup(a.accountId))\n  set x to \(prop) of messages 1 thru \(k) of mb\n  return {x}\nend tell")
                        lastMs = ms(since: t0); row["\(prop.replacingOccurrences(of: " ", with: "_"))Ms"] = lastMs
                        if let pcode { failures.append(pcode); row["status"] = pcode; failedStage = prop; break }
                        if let st = statusOf(pd) { failures.append(st); row["status"] = st; failedStage = prop; break }
                        cols[prop] = items(items(pd)[safe: 0])
                    }
                    fetchMs += ms(since: fetchStart)
                    if let failedStage { stageNote(failedStage) }
                    let looked = k, n = inboxCount
                    let ids = cols["id"] ?? [], subjects = cols["subject"] ?? [], senders = cols["sender"] ?? [], dates = cols["date received"] ?? [], reads = cols["read status"] ?? []
                    var taken = 0, inRange = 0, inRangeUnread = 0, oldestInRange = true
                    for i in 0..<ids.count {
                        let isUnread = !(reads[safe: i]?.booleanValue ?? true)
                        let date = dates[safe: i]?.dateValue
                        if let since, let date, date < since { oldestInRange = false; continue }
                        if let until, let date, date > until { continue }
                        if dated && date == nil { continue }
                        inRange += 1; if isUnread { inRangeUnread += 1 }
                        if mode == "unread" && !isUnread { continue }
                        if taken >= limit { continue }
                        var m: [String: Any] = ["ref": "\(a.accountId)/\(ids[i].int32Value)", "account": a.kind, "accountId": "acct:\(a.accountId)", "accountName": a.name, "subject": str(subjects[safe: i]), "from": str(senders[safe: i]), "unread": isUnread]
                        if let date { m["date"] = ISO8601DateFormatter().string(from: date) }
                        messages.append(m)
                        taken += 1
                    }
                    // A dated read that never reached a message older than `since` may have more beyond the window: said, not hidden.
                    if dated && since != nil && oldestInRange && n > looked { windowExhausted = true; row["windowExhausted"] = true }
                    unread += dated ? inRangeUnread : inboxUnread
                    matched += dated ? inRange : (mode == "unread" ? inboxUnread : inboxCount)
                    if row["status"] == nil { row["status"] = "ok" }; row["inbox"] = n; row["returned"] = taken
                    results.append(row)
                    continue
                }
                let src = """
                tell application "Mail"
                \(accountLookup(a.accountId))
                  set ms to (messages of mb\(filter))
                  set n to count of ms
                  set k to n
                  if k > \(limit * 3) then set k to \(limit * 3)
                  set out to {}
                  repeat with i from 1 to k
                    set m to item i of ms
                    set out to out & {{id of m, subject of m, sender of m, date received of m, read status of m}}
                  end repeat
                  return {unread count of mb, n, out}
                end tell
                """
                let (d, fcode, _) = run(src)
                fetchMs += ms(since: fetchStart)
                if let fcode { failures.append(fcode); row["status"] = fcode; row["stage"] = "fetch"; row["errorNumber"] = lastErr; results.append(row); continue }
                if let st = statusOf(d) { failures.append(st); row["status"] = st; row["stage"] = "fetch"; results.append(row); continue }
                let parts = items(d)
                inboxUnread = Int(parts[safe: 0]?.int32Value ?? 0); inboxCount = Int(parts[safe: 1]?.int32Value ?? 0)
                unread += inboxUnread; matched += inboxCount
                var returned = 0
                for r in items(parts[safe: 2]) {
                    let f = items(r)
                    var m: [String: Any] = ["ref": "\(a.accountId)/\(f[safe: 0]?.int32Value ?? 0)", "account": a.kind, "accountId": "acct:\(a.accountId)", "accountName": a.name, "subject": str(f[safe: 1]), "from": str(f[safe: 2]), "unread": !(f[safe: 4]?.booleanValue ?? true)]
                    if let date = f[safe: 3]?.dateValue { m["date"] = ISO8601DateFormatter().string(from: date) }
                    messages.append(m); returned += 1
                }
                row["status"] = "ok"; row["inbox"] = inboxCount; row["returned"] = returned
                results.append(row)
            }
            // The call was cancelled or timed out while queued or between accounts: the broker has already answered it.
            if stoppedBy != nil { return }
            let okCount = results.filter { ($0["status"] as? String) == "ok" }.count
            if okCount == 0 {
                // Every account failed: an explicit error, never zeros.
                let first = failures.first(where: { !$0.hasPrefix("ambiguous-") }) ?? "mail-error"
                let at = results.first(where: { ($0["status"] as? String) == first }), where_ = at.map { " at \($0["stage"] as? String ?? "?") (\($0["errorNumber"] as? Int ?? 0))" } ?? ""
                call.fail(first, "Mail could not be read: \(first)\(where_). I won't guess what is in your inbox.", .unavailable); return
            }
            let failedAny = results.contains { ($0["status"] as? String) != "ok" }
            let coverage = failedAny || !ambiguous.isEmpty || windowExhausted ? "partial" : "complete"
            messages.sort { ($0["date"] as? String ?? "") > ($1["date"] as? String ?? "") }
            let shown = Array(messages.prefix(limit))
            call.finish(["messages": shown, "mode": mode, "unread": unread, "matched": matched, "accounts": chosen.map { $0.kind } as [String], "accountIds": chosen.map { "acct:\($0.accountId)" } as [String], "failures": failures,
                         "coverage": coverage, "accountResults": results, "windowed": mode != "search", "windowExhausted": windowExhausted,
                         "scope": ["kind": onlyKind ?? "all", "dated": dated],
                         "timings": ["queueWaitMs": queueWaitMs, "accountsMs": accountsMs, "mailboxMs": resolveMs, "fetchMs": fetchMs, "totalMs": ms(since: startedAt) + queueWaitMs]], receiptExtra: ["count": shown.count, "accountResults": results.map(mailNumbersOnly), "failedStages": results.compactMap { $0["stage"] as? String }])
        case "count", "timing":
            // count: the fast path (unread and message counts only, no message fetched) so "any new Gmail" can answer first.
            // timing: probe only; per account, two alternatives to the per-property fetch, for the next decision. Numbers only.
            let grants = (call.args["accounts"] as? [String]) ?? []
            guard !grants.isEmpty else { call.fail("consent", "No Mail account is switched on for TAI.", .refused); return }
            let (all, code, message) = accounts()
            if let code { call.fail(code, message ?? "Mail could not answer.", code == "permission" ? .denied : .unavailable); return }
            let k = max(1, min((call.args["limit"] as? Int) ?? 10, 30))
            var rows: [[String: Any]] = []
            for a in mailAllowed(all, grants: grants).allowed {
                if let why = staleReason(call.call) { noteStale(); _ = why; return }
                var row: [String: Any] = ["kind": a.kind]
                func timed(_ name: String, _ body: String) {
                    let t0 = Date()
                    let (d, c, _) = run("tell application \"Mail\"\n\(accountLookup(a.accountId))\n\(body)\nend tell")
                    row["\(name)Ms"] = ms(since: t0)
                    if c != nil { row["\(name)Error"] = lastErr } else if let st = statusOf(d) { row["\(name)Stage"] = st } else if name == "count" { let p = items(d); row["unread"] = Int(p[safe: 0]?.int32Value ?? 0); row["count"] = Int(p[safe: 1]?.int32Value ?? 0) }
                }
                if call.op == "count" { timed("count", "  return {unread count of mb, count of messages of mb}") }
                else {
                    timed("loopOneRange", "  set r to messages 1 thru \(k) of mb\n  set out to {}\n  repeat with m in r\n    set out to out & {{id of m, subject of m}}\n  end repeat\n  return out")
                    timed("referenceRange", "  set r to a reference to (messages 1 thru \(k) of mb)\n  set x to id of r\n  set y to subject of r\n  return {x, y}")
                }
                rows.append(row)
            }
            call.finish(["accounts": rows], receiptExtra: ["count": rows.count, "accountResults": rows])
        case "message":
            let grants = (call.args["accounts"] as? [String]) ?? []
            let ref = (call.args["ref"] as? String) ?? ""
            guard let slash = ref.lastIndex(of: "/"), !grants.isEmpty else { call.fail("invalid", "Which message? Ask for your recent mail first.", .invalid); return }
            let refAccount = String(ref[..<slash]), refMessage = Int(ref[ref.index(after: slash)...])
            guard let messageId = refMessage, !refAccount.isEmpty else { call.fail("invalid", "Which message? Ask for your recent mail first.", .invalid); return }
            let startedAt = Date()
            let (all, code, message) = accounts()
            if let code { call.fail(code, message ?? "Mail could not answer.", code == "permission" ? .denied : .unavailable); return }
            // By the account's own id, never its position or its name: an old index reference finds no account and is refused.
            guard let a = all.first(where: { $0.accountId == refAccount }) else { call.fail("invalid", "That message reference is from before LocAI tracked accounts by identity. Ask for your recent mail again.", .invalid); return }
            guard mailAllowed(all, grants: grants).allowed.contains(where: { $0.accountId == a.accountId }) else { call.fail("consent", "That message is in an account you haven't switched on for TAI.", .refused); return }
            if staleReason(call.call) != nil { noteStale(); return }
            let src = """
            tell application "Mail"
            \(accountLookup(a.accountId))
              set m to first message of mb whose id is \(messageId)
              return {subject of m, sender of m, date received of m, content of m}
            end tell
            """
            let (d, c2, m2) = run(src)
            if let c2 { call.fail(c2, m2 ?? "Mail could not answer.", c2 == "permission" ? .denied : .unavailable); return }
            if let st = statusOf(d) { call.fail(st, "Mail could not open that message (\(st)). I won't guess what it says.", .unavailable); return }
            let f = items(d)
            let body = str(f[safe: 3])
            var out: [String: Any] = ["ref": ref, "account": a.kind, "accountId": "acct:\(a.accountId)", "accountName": a.name, "subject": str(f[safe: 0]), "from": str(f[safe: 1]), "body": String(body.prefix(6000)), "truncated": body.count > 6000,
                                      "timings": ["queueWaitMs": queueWaitMs, "totalMs": ms(since: startedAt) + queueWaitMs]]
            if let date = f[safe: 2]?.dateValue { out["date"] = ISO8601DateFormatter().string(from: date) }
            call.finish(out, receiptExtra: ["count": 1, "chars": min(body.count, 6000)])
        default:
            call.fail("unsupported", "mail has no operation \(call.op). It reads only.", .invalid)
        }
    }
}

extension Array {
    subscript(safe i: Int) -> Element? { i >= 0 && i < count ? self[i] : nil }
}
