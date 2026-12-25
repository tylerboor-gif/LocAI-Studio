// LocAI v6.8.8.13 session 1 (A1) — LocAI Vault.app entry point (bundle id local.locai.vault). A background app with no window and no
// macOS permission, started by the LocAI launcher as its own child: the two talk over the pipes the launcher made for it
// (standard input and output), never over a socket or a port. scripts/tai-native/vault-client.mjs is the other end.
import Foundation

guard CommandLine.arguments.contains("--stdio") else {
    brokerLog("LocAI Vault is started by the LocAI launcher, not directly.")
    exit(64)
}
BrokerRuntime(app: "vault", modules: [SystemModule(app: "vault"), VaultModule(store: VaultKeychain(), net: VaultNet(), signing: vaultSigningMode)]).runPiped(maxFrame: VAULT_MAX_FRAME)
