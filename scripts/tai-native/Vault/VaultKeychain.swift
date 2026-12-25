// LocAI v6.8.8.13 session 1 (A1) — LocAI Vault's keys in the Mac's Keychain, one item a provider (service
// "LocAI.ProviderVault.<provider>"), and how this app is signed.
//
// macOS lets the app that made an item read it, and asks Ty before any other app may. The item is never synced to iCloud. Its
// comment holds the key's last four characters, so `status` never reads a key.
// VERIFY on the owner's Mac: LocAI signs its apps itself, without an Apple team, so macOS keeps these items in the login
// keychain; there "when unlocked, this device only" says what LocAI asks for, and the login keychain's own lock is what holds.
// For such an app macOS also remembers the exact build that made the item, so a rebuilt LocAI Vault may be asked about once for
// each key ("Always Allow"). That is why build.mjs rebuilds LocAI Vault only when its own sources change.
import Foundation
import Security

final class VaultKeychain: VaultStore {
    private func item(_ provider: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: vaultService(provider), kSecAttrAccount as String: VAULT_ACCOUNT, kSecAttrSynchronizable as String: false]
    }
    func hint(_ provider: String) -> String? {
        var q = item(provider)
        q[kSecReturnAttributes as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitOne
        var found: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &found) == errSecSuccess, let a = found as? [String: Any] else { return nil }
        return a[kSecAttrComment as String] as? String ?? ""
    }
    func key(_ provider: String) -> Result<String, VaultProblem> {
        var q = item(provider)
        q[kSecReturnData as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitOne
        var found: CFTypeRef?
        let s = SecItemCopyMatching(q as CFDictionary, &found)
        if s == errSecItemNotFound { return .failure(VaultProblem("no-key")) }
        guard s == errSecSuccess, let data = found as? Data, let key = String(data: data, encoding: .utf8), vaultKeyProblem(key) == nil else { refused("read", s); return .failure(VaultProblem("keychain")) }
        return .success(key)
    }
    func save(_ provider: String, key: String, hint: String) -> VaultProblem? {
        let value: [String: Any] = [kSecValueData as String: Data(key.utf8), kSecAttrComment as String: hint, kSecAttrLabel as String: "LocAI \(provider) key",
                                    kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        var s = SecItemUpdate(item(provider) as CFDictionary, value as CFDictionary)
        if s == errSecItemNotFound { s = SecItemAdd(item(provider).merging(value) { _, new in new } as CFDictionary, nil) }
        if s != errSecSuccess { refused("save", s); return VaultProblem("keychain") }
        return nil
    }
    func remove(_ provider: String) -> VaultProblem? {
        let s = SecItemDelete(item(provider) as CFDictionary)
        if s != errSecSuccess && s != errSecItemNotFound { refused("delete", s); return VaultProblem("keychain") }
        return nil
    }
    /// The Keychain's own number and what was asked, never the item.
    private func refused(_ what: String, _ status: OSStatus) { brokerLog("keychain \(what) refused (\(status))") }
}

/// How this app is signed: "self-signed" (LocAI's own identity, kept across builds), "ad-hoc", or "unknown".
func vaultSigningMode() -> String {
    var me: SecCode?, onDisk: SecStaticCode?, facts: CFDictionary?
    guard SecCodeCopySelf(SecCSFlags(), &me) == errSecSuccess, let me, SecCodeCopyStaticCode(me, SecCSFlags(), &onDisk) == errSecSuccess, let onDisk,
          SecCodeCopySigningInformation(onDisk, SecCSFlags(rawValue: kSecCSSigningInformation), &facts) == errSecSuccess, let d = facts as? [String: Any] else { return "unknown" }
    let adHoc: UInt32 = 0x2   // kSecCodeSignatureAdhoc
    if ((d[kSecCodeInfoFlags as String] as? NSNumber)?.uint32Value ?? 0) & adHoc != 0 { return "ad-hoc" }
    return (d[kSecCodeInfoCertificates as String] as? [Any])?.isEmpty == false ? "self-signed" : "unknown"
}
