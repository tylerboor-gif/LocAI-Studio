// v6.8.7.1.2 browse-b: did macOS ask for keychain access during this run? LocAI Browser must never touch Ty's login
// keychain (D2: no personal stores). On Checkpoint B (1da9d7eb) macOS asked for "LocAI Browser WebCrypto Master Key"
// (WebKit's default store for its WebCrypto master key) while live pages were open. Only Ty saw the dialog, so the
// probe asks him once, at the end of the stage. keychainPrompted: false expected.
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const a = await ctx.ask('During this run, did macOS ask for keychain access (for example "LocAI Browser WebCrypto Master Key")? Type y or n, then Enter.');
  if (a == null) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const s = String(a).trim().toLowerCase();
  if (!/^(y|yes|n|no)$/.test(s)) return { status: 'not-run', code: 'OWNER_ANSWER_UNCLEAR' };
  const keychainPrompted = s.startsWith('y');
  return { status: keychainPrompted ? 'fail' : 'pass', code: keychainPrompted ? 'KEYCHAIN_PROMPTED' : 'NO_KEYCHAIN_PROMPT', metrics: { keychainPrompted } };
}
