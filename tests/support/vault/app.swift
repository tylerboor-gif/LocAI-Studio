// LocAI Vault as scripts/tai-native/vault-sim.mjs runs it: the shipped BrokerCore, VaultRules, VaultNet and VaultModule, with keys in memory
// in place of the Keychain, and every provider call sent to one server on this machine (VAULT_SIM_UPSTREAM). $0, no provider.
import Foundation

final class SimStore: VaultStore {
    private var keys: [String: (key: String, hint: String)] = [:]
    func hint(_ provider: String) -> String? { keys[provider]?.hint }
    func key(_ provider: String) -> Result<String, VaultProblem> { keys[provider].map { .success($0.key) } ?? .failure(VaultProblem("no-key")) }
    func save(_ provider: String, key: String, hint: String) -> VaultProblem? { keys[provider] = (key, hint); return nil }
    func remove(_ provider: String) -> VaultProblem? { keys[provider] = nil; return nil }
}
guard let upstream = ProcessInfo.processInfo.environment["VAULT_SIM_UPSTREAM"], upstream.hasPrefix("http://127.0.0.1:") else { exit(64) }
let simNet = VaultNet()
simNet.reroute = { url in
    let whole = url.absoluteString, path = whole.range(of: "://").flatMap { whole[$0.upperBound...].firstIndex(of: "/") }
    return URL(string: upstream + (path.map { String(whole[$0...]) } ?? "/")) ?? url
}
print("a stray print goes to standard error, never between two frames")
BrokerRuntime(app: "vault", modules: [SystemModule(app: "vault"), VaultModule(store: SimStore(), net: simNet, signing: { "self-signed" })]).runPiped(maxFrame: VAULT_MAX_FRAME)
