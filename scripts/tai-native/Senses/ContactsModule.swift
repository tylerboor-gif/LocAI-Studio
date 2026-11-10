// LocAI v6.8.6.6 Gate 4a — module "contacts" in LocAI Senses.app: read the owner's contacts (Contacts framework), READ ONLY.
// Nothing is created, edited or deleted: this module has no write call (house rule 6). Every contact carries its stable
// identifier (CNContact.identifier): TAI refers to a person by that id, never by a name match, so two people with the
// same name stay two people and TAI asks which one.
//   requestAccess  macOS's Contacts prompt (from an owner click)
//   search         {query, limit ≤ 5}: people whose name matches; name, nickname, phone numbers, emails, birthday
//   contact        {id}: one person by identifier (an id that no longer exists is said, never replaced)
// Contact details go to LocAI on this Mac; receipts carry counts only.
// VERIFY on the owner's Mac (macOS 26): authorizationStatus(for: .contacts) and requestAccess; predicateForContacts(matchingName:).
import Contacts
import Foundation

func contactsPermission() -> String {
    switch CNContactStore.authorizationStatus(for: .contacts) {
    case .authorized: return "granted"
    case .limited: return "limited"
    case .notDetermined: return "not-requested"
    case .denied, .restricted: return "denied"
    @unknown default: return "unknown"
    }
}

final class ContactsModule: BrokerModule {
    let id = "contacts"
    let version = "1"
    private let store = CNContactStore()
    private let keys: [CNKeyDescriptor] = [CNContactIdentifierKey, CNContactGivenNameKey, CNContactFamilyNameKey, CNContactNicknameKey, CNContactOrganizationNameKey,
                                           CNContactPhoneNumbersKey, CNContactEmailAddressesKey, CNContactBirthdayKey].map { $0 as CNKeyDescriptor }
    private let queue = DispatchQueue(label: "locai.senses.contacts")

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["requestAccess", "search", "contact"], "readiness": "ready", "readinessReason": "",
         "permission": ["contacts": contactsPermission()], "osGating": ["minimum": "26.0"], "writes": "none"]
    }
    func shutdown() {}

    private func row(_ c: CNContact) -> [String: Any] {
        let label = { (l: String?) -> String in l.map { CNLabeledValue<NSString>.localizedString(forLabel: $0) } ?? "" }
        var out: [String: Any] = ["id": c.identifier, "name": [c.givenName, c.familyName].filter { !$0.isEmpty }.joined(separator: " "),
                                  "phones": c.phoneNumbers.prefix(5).map { ["label": label($0.label), "number": $0.value.stringValue] },
                                  "emails": c.emailAddresses.prefix(5).map { ["label": label($0.label), "address": String($0.value)] }]
        if !c.nickname.isEmpty { out["nickname"] = c.nickname }
        if !c.organizationName.isEmpty { out["organization"] = c.organizationName }
        if let b = c.birthday, let m = b.month, let d = b.day { out["birthday"] = b.year.map { String(format: "%04d-%02d-%02d", $0, m, d) } ?? String(format: "--%02d-%02d", m, d) }
        return out
    }

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "requestAccess":
            store.requestAccess(for: .contacts) { _, _ in DispatchQueue.main.async { call.finish(["permission": contactsPermission()]) } }
        case "search", "contact":
            guard ["granted", "limited"].contains(contactsPermission()) else { call.fail("permission", "Contacts access is \(contactsPermission()) for LocAI Senses.", .denied); return }
            let op = call.op, args = call.args
            queue.async {
                do {
                    if op == "contact" {
                        guard let id = args["id"] as? String, !id.isEmpty, id.count <= 200 else { DispatchQueue.main.async { call.fail("invalid", "Which contact?", .invalid) }; return }
                        let found = try self.store.unifiedContacts(matching: CNContact.predicateForContacts(withIdentifiers: [id]), keysToFetch: self.keys)
                        let rows = found.map(self.row)
                        DispatchQueue.main.async { rows.isEmpty ? call.fail("gone", "That contact is no longer in Contacts.", .unavailable) : call.finish(["contact": rows[0]], receiptExtra: ["count": 1]) }
                        return
                    }
                    let q = ((args["query"] as? String) ?? "").trimmingCharacters(in: .whitespaces)
                    guard q.count >= 1, q.count <= 80 else { DispatchQueue.main.async { call.fail("invalid", "Whose contact?", .invalid) }; return }
                    let limit = max(1, min((args["limit"] as? Int) ?? 5, 5))
                    let found = try self.store.unifiedContacts(matching: CNContact.predicateForContacts(matchingName: q), keysToFetch: self.keys)
                    let rows = found.prefix(limit).map(self.row)
                    DispatchQueue.main.async { call.finish(["contacts": rows, "matched": found.count], receiptExtra: ["count": rows.count]) }
                } catch {
                    DispatchQueue.main.async { call.fail("contacts-error", "Contacts could not answer.", .unavailable) }
                }
            }
        default:
            call.fail("unsupported", "contacts has no operation \(call.op). It reads only.", .invalid)
        }
    }
}
