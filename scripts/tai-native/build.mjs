// ── scripts/tai-native/build.mjs (v6.8.5 M1) — build LocAI Voice.app and LocAI Senses.app ──
//
// No Xcode project: swiftc compiles each bundle's sources, this script assembles the .app folder, signs it and
// writes the `build` section of .locai/native/report.json. Builds are skipped while a bundle's source hash is
// unchanged (`--force` rebuilds, used by the Mac loop A "permissions survive a rebuild" check).
//
// Signing: the free self-signed identity "LocAI Local Code Signing" when the owner created it (macOS then keeps
// permission grants across rebuilds); otherwise ad-hoc, reported plainly as "permissions may not persist".
// The report holds versions, compiler output and signing facts only: no tokens, no personal content, and the
// home folder is shortened to "~".
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, renameSync, readdirSync, statSync } from 'node:fs';
import { homedir, arch as osArch } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Sources live in <selfRoot>/scripts/tai-native; paths come from selfRoot (tests bundle this file elsewhere). */
export const nativeDirFor = (selfRoot) => join(selfRoot, 'scripts', 'tai-native');
export const SIGNING_IDENTITY = 'LocAI Local Code Signing';
export const MIN_MACOS = '26.0';

// v6.8.8.7 s4 (H2): the one AppleScript runner (Mail's reads and the media controls) is Shared, compiled into Senses.
const sensesSources = (nativeDir) => ['Shared/BrokerCore.swift', 'Shared/AppleScriptRunner.swift', ...readdirSync(join(nativeDir, 'Senses')).filter(f => f.endsWith('.swift')).sort().map(f => `Senses/${f}`)];
const browserSources = (nativeDir) => ['Shared/BrokerCore.swift', ...readdirSync(join(nativeDir, 'Browser')).filter(f => f.endsWith('.swift')).sort().map(f => `Browser/${f}`)];
// v6.8.8.6 session 6 (H2): the one commit rule set rides with the page scripts; act.js runs after it (BrowserModule.swift).
const browserResources = (nativeDir) => [...readdirSync(join(nativeDir, 'Browser', 'page')).filter(f => f.endsWith('.js')).sort().map(f => `Browser/page/${f}`), 'commit-rules.mjs'];
export const APPS = Object.freeze({
  voice: { bundle: 'LocAI Voice.app', exe: 'LocAIVoice', id: 'local.locai.voice', plist: 'Voice/Info.plist', sources: (_nativeDir) => ['Shared/BrokerCore.swift', 'Voice/Ambient.swift', 'Voice/AudioInputs.swift', 'Voice/BargeIn.swift', 'Voice/GeneratedPlayback.swift', 'Voice/InputChoice.swift', 'Voice/Scribe.swift', 'Voice/SignalMeter.swift', 'Voice/SoundGate.swift', 'Voice/SpeechVocabulary.swift', 'Voice/TurnTrial.swift', 'Voice/VoiceModule.swift', 'Voice/main.swift'] },
  senses: { bundle: 'LocAI Senses.app', exe: 'LocAISenses', id: 'local.locai.senses', plist: 'Senses/Info.plist', sources: sensesSources },
  // v6.8.7.1 D2: TAI's own WebKit browser. No macOS privacy permissions (its Info.plist has no usage keys), so web content
  // never shares a process with Mail, Contacts or the camera. Its page scripts are plain .js resources shared with the
  // Linux twin (fixture-browser.mjs), so both run the very same scripts.
  browser: { bundle: 'LocAI Browser.app', exe: 'LocAIBrowser', id: 'local.locai.browser', plist: 'Browser/Info.plist', sources: browserSources, resources: browserResources },
  // v6.8.8.1 Gate A: SHARP's one-shot runner. Started by the launcher for one scan and gone when it is done (never
  // resident, never beside Qwen in LocAI Senses); no macOS privacy permissions and no broker connection.
  shape: { bundle: 'LocAI Shape.app', exe: 'LocAIShape', id: 'local.locai.shape', plist: 'Shape/Info.plist', sources: (_nativeDir) => ['Shape/ShapeMath.swift', 'Shape/ShapeRunner.swift', 'Shape/main.swift'] },
  /* v6.8.8.13 session 1 (A1): LocAI Vault keeps his provider keys in the Keychain and makes the provider calls itself (vault-client.mjs
     starts it as a child, over pipes: no socket, no port). It holds no macOS permission. `ownSourcesOnly`: macOS ties a saved key to
     the exact build of a self-signed app, and may ask Ty for his password again after a rebuild, once a key; so LocAI Vault is built
     again only when its own sources change, not when this script, macOS, the SDK or the compiler does. */
  vault: { bundle: 'LocAI Vault.app', exe: 'LocAIVault', id: 'local.locai.vault', plist: 'Vault/Info.plist', ownSourcesOnly: true, sources: (nativeDir) => ['Shared/BrokerCore.swift', ...readdirSync(join(nativeDir, 'Vault')).filter(f => f.endsWith('.swift')).sort().map(f => `Vault/${f}`)] },
});

export const outDirFor = (selfRoot) => join(selfRoot, '.locai', 'native');
export const bundlePath = (selfRoot, app) => join(outDirFor(selfRoot), APPS[app].bundle);
const stampPath = (selfRoot, app) => join(outDirFor(selfRoot), `${app}.source-sha256`);

/** Hash of everything that goes into one bundle: its sources, its Info.plist and (but for `ownSourcesOnly`) this build script. */
/* v6.8.8.9 s8 (0.6): the hash is kept with each file's size and modified time (a stat is cheap; reading and hashing about a
   megabyte of sources per app on the launcher's loop, at every status read, was not): any change to a file's size or time
   hashes again. */
const hashMemo = new Map();
export function sourceHash(selfRoot, app) {
  const nativeDir = nativeDirFor(selfRoot);
  const files = [...APPS[app].sources(nativeDir), ...(APPS[app].resources?.(nativeDir) ?? []), APPS[app].plist, ...(APPS[app].ownSourcesOnly ? [] : ['build.mjs', 'build.sh'])];
  let sig = '';
  try { sig = files.map(f => { const st = statSync(join(nativeDir, f)); return `${f}:${st.size}:${st.mtimeMs}`; }).join('|'); } catch { sig = ''; }
  const key = `${nativeDir}|${app}`, memo = hashMemo.get(key);
  if (sig && memo?.sig === sig) return memo.hash;
  const h = createHash('sha256');
  for (const f of files) { h.update(f + '\0'); h.update(readFileSync(join(nativeDir, f))); h.update('\0'); }
  const hash = h.digest('hex');
  if (sig) hashMemo.set(key, { sig, hash });
  return hash;
}

/* v6.8.6 Gate G — the build stamp also records the macOS build, SDK and compiler a bundle was built with, so an OS (or
   Xcode) upgrade marks both apps stale and the next tai:native-check rebuilds them. */
export const platformStampOf = (facts) => facts ? { macOSBuild: facts.macOS?.build ?? 'Unknown', sdkVersion: facts.sdkVersion ?? 'Unknown', swiftVersion: facts.swiftVersion ?? 'Unknown' } : null;
let cachedPlatform = null;
/** This Mac's macOS build, SDK and compiler (darwin only). Null elsewhere: then only sources count.
 *  v6.8.8.9 s8 (0.6): read once per launcher and again when a build asks (`fresh`), not every 30 s: the three commands ran
 *  synchronously on the launcher's loop at a speak request (a macOS update restarts the Mac, and so the launcher). */
export function currentPlatformStamp(platform = process.platform, fresh = false) {
  if (platform !== 'darwin') return null;
  if (cachedPlatform && !fresh) return cachedPlatform.value;
  const first = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n')[0] || 'Unknown'; } catch { return 'Unknown'; } };
  const value = { macOSBuild: first('sw_vers', ['-buildVersion']), sdkVersion: first('xcrun', ['--show-sdk-version']), swiftVersion: first('swiftc', ['--version']) };
  cachedPlatform = { at: Date.now(), value };
  return value;
}
function readStamp(selfRoot, app) {
  let raw = '';
  try { raw = readFileSync(stampPath(selfRoot, app), 'utf8').trim(); } catch { return null; }
  if (/^[0-9a-f]{64}$/.test(raw)) return { sourceHash: raw };   // pre-6.8.6 stamp: sources only
  try { const v = JSON.parse(raw); return v && typeof v.sourceHash === 'string' ? v : { sourceHash: '' }; } catch { return { sourceHash: '' }; }
}
/** Why a built bundle is out of date: sources, macOS build, SDK or compiler; null when fresh. */
export function staleReason(selfRoot, app, platform = currentPlatformStamp()) {
  const st = readStamp(selfRoot, app);
  if (!st) return 'unstamped';
  if (st.sourceHash !== sourceHash(selfRoot, app)) return 'sources';
  if (platform && !APPS[app].ownSourcesOnly) {
    if (!st.macOSBuild) return 'os';   // built before LocAI recorded the OS
    if (st.macOSBuild !== platform.macOSBuild) return 'os';
    if (st.sdkVersion !== platform.sdkVersion) return 'sdk';
    if (st.swiftVersion !== platform.swiftVersion) return 'compiler';
    if (st.sdk27Enabled !== (sdkCompileFlags(platform.sdkVersion).length > 0)) return 'sdk-features';
  }
  return null;
}
export function freshness(selfRoot, app, platform = currentPlatformStamp()) {
  const exe = join(bundlePath(selfRoot, app), 'Contents', 'MacOS', APPS[app].exe);
  if (!existsSync(exe)) return 'missing';
  const why = staleReason(selfRoot, app, platform);
  return why === 'unstamped' ? 'unstamped' : why ? 'stale' : 'fresh';
}
/** SDK 27 bindings compile-probed on the owner SDK 27.2 (receipt 6780650372).
 * SDK26 remains excluded. Explicit 0 disables the integration for diagnosis.
 * Full helper compilation/runtime acceptance remains separately reported. */
export function sdkCompileFlags(sdkVersion, env = process.env) {
  if (env?.LOCAI_ENABLE_SDK_27 === '0') return [];
  const major = Number(String(sdkVersion ?? '').split('.')[0]);
  return Number.isFinite(major) && major >= 27 ? ['-D', 'LOCAI_SDK_27'] : [];
}
/** v6.8.8 P0: the probe-only Private Cloud Compute profile (Senses/AppleProbeAFM2.swift) uses `.model(_:)` on a profile,
 *  a spelling not yet proven on the owner's SDK. Before LocAI Senses is compiled, this exact code is typechecked on its
 *  own; only if it compiles is `-D LOCAI_PCC_PROFILE` passed, so a wrong spelling can never stop LocAI Senses building
 *  (the operation then answers "not-compiled"). PCC_PROFILE_CHECK_LINES appear verbatim in AppleProbeAFM2.swift. */
export const PCC_PROFILE_CHECK_LINES = Object.freeze([
  'let profile = LanguageModelSession.Profile { Instructions(AFM2_PCC_INSTRUCTION) }.model(PrivateCloudComputeLanguageModel())',
  'let session = LanguageModelSession(profile: profile)   // fresh and thrown away: no tools, no history',
  'return try await session.respond(to: AFM2_PCC_PROMPT, options: GenerationOptions(temperature: 0, maximumResponseTokens: 16)).content',
]);
export const PCC_PROFILE_CHECK_SOURCE = ['import Foundation', 'import FoundationModels',
  'let AFM2_PCC_PROMPT = "Reply with the single word ready."', 'let AFM2_PCC_INSTRUCTION = "Reply with one word."',
  '@available(macOS 27.0, *)', '@MainActor func afm2PccCheck() async throws -> String {', ...PCC_PROFILE_CHECK_LINES.map(l => `    ${l}`), '}', ''].join('\n');
export async function pccProfileFlags(selfRoot, app, sdkFlags, target, run) {
  if (app !== 'senses' || !sdkFlags.includes('LOCAI_SDK_27')) return { flags: [], checked: false };
  const dir = join(outDirFor(selfRoot), 'build'); mkdirSync(dir, { recursive: true });
  const file = join(dir, 'pcc-profile-check.swift');
  writeFileSync(file, PCC_PROFILE_CHECK_SOURCE);
  const r = await run('xcrun', ['swiftc', '-typecheck', '-swift-version', '5', '-target', target, file], { timeout: 120000 });
  rmSync(file, { force: true });
  const firstError = String((r.stdout ?? '') + (r.stderr ?? '')).split('\n').find(l => /error:/.test(l)) ?? null;
  return r.code === 0 ? { flags: ['-D', 'LOCAI_PCC_PROFILE'], checked: true, compiled: true } : { flags: [], checked: true, compiled: false, firstError: firstError ? scrub(firstError).slice(0, 300) : null };
}
/** v6.8.8 P1b (item 1): the turn profiles (Senses/AppleTurnProfiles.swift) use two spellings not yet proven on the
 *  owner's SDK (a plain `if` around a tool inside a Profile's builder; `case .prompt` over the history's entries). The
 *  file depends on nothing else in LocAI Senses, so it is typechecked by itself first; only if it compiles is
 *  `-D LOCAI_TURN_PROFILES` passed. A wrong spelling can never stop LocAI Senses building: `open` then answers profiles
 *  "not-compiled" and TypeScript keeps the two sessions, saying so on each turn. */
export const TURN_PROFILES_SOURCE = 'Senses/AppleTurnProfiles.swift';
export async function turnProfileFlags(selfRoot, app, sdkFlags, target, run) {
  if (app !== 'senses' || !sdkFlags.includes('LOCAI_SDK_27')) return { flags: [], checked: false };
  const file = join(nativeDirFor(selfRoot), TURN_PROFILES_SOURCE);
  if (!existsSync(file)) return { flags: [], checked: false };
  const r = await run('xcrun', ['swiftc', '-typecheck', '-parse-as-library', '-swift-version', '5', '-target', target, ...sdkFlags, '-D', 'LOCAI_TURN_PROFILES', file], { timeout: 120000 });
  const firstError = String((r.stdout ?? '') + (r.stderr ?? '')).split('\n').find(l => /error:/.test(l)) ?? null;
  return r.code === 0 ? { flags: ['-D', 'LOCAI_TURN_PROFILES'], checked: true, compiled: true } : { flags: [], checked: true, compiled: false, firstError: firstError ? scrub(firstError).slice(0, 300) : null };
}
/* v6.8.8.8 session 7B (Gate L, rule 19): the required tool-calling mode (Senses/AppleRequiredTools.swift, typechecked here
   first) is gone with the forms that used it; the live read (`simple`) never asks it. */
/** v6.8.8.8 session 7 (O1): a turn's tool calls in the order the model wrote them (Senses/AppleToolOrder.swift) are read
 *  from the session's record with spellings not yet proven on the owner's SDK. The file depends on nothing else in LocAI
 *  Senses, so it is typechecked by itself first; only if it compiles is `-D LOCAI_TOOL_ORDER` passed. A wrong spelling can
 *  never stop LocAI Senses building: `respond` then sends no order, and TypeScript orders the calls itself. */
export const TOOL_ORDER_SOURCE = 'Senses/AppleToolOrder.swift';
export async function toolOrderFlags(selfRoot, app, sdkFlags, target, run) {
  if (app !== 'senses') return { flags: [], checked: false };
  const file = join(nativeDirFor(selfRoot), TOOL_ORDER_SOURCE);
  if (!existsSync(file)) return { flags: [], checked: false };
  const r = await run('xcrun', ['swiftc', '-typecheck', '-parse-as-library', '-swift-version', '5', '-target', target, ...sdkFlags, '-D', 'LOCAI_TOOL_ORDER', file], { timeout: 120000 });
  const firstError = String((r.stdout ?? '') + (r.stderr ?? '')).split('\n').find(l => /error:/.test(l)) ?? null;
  return r.code === 0 ? { flags: ['-D', 'LOCAI_TOOL_ORDER'], checked: true, compiled: true } : { flags: [], checked: true, compiled: false, firstError: firstError ? scrub(firstError).slice(0, 300) : null };
}
/** v6.8.8.8 session 8 (Gate V5): the words LocAI Voice's recognizer should expect (Voice/SpeechVocabulary.swift: Apple's
 *  `AnalysisContext`) use spellings not yet proven on the owner's SDK; and since session 9 (Y3, Y5) the names in his Music
 *  library are read by LocAI Senses (Senses/MusicLibrary.swift: Apple's `iTunesLibrary`), so macOS asks him once, for one
 *  app. Each file depends on nothing else in its app, so each is typechecked by itself first, as AppleToolOrder.swift is
 *  (toolOrderFlags); only a file that compiles gets its flag (`-D LOCAI_SPEECH_VOCABULARY` for LocAI Voice,
 *  `-D LOCAI_MUSIC_LIBRARY` for LocAI Senses). A wrong spelling can never stop an app building: the names are then not
 *  given (or the library reads as not compiled), and the report says which file did not compile. */
export const SPEECH_VOCABULARY_SOURCES = Object.freeze([['Voice/SpeechVocabulary.swift', 'LOCAI_SPEECH_VOCABULARY']]);
export const MUSIC_LIBRARY_SOURCES = Object.freeze([['Senses/MusicLibrary.swift', 'LOCAI_MUSIC_LIBRARY']]);
export async function speechVocabularyFlags(selfRoot, app, sdkFlags, target, run) {
  const sources = app === 'voice' ? SPEECH_VOCABULARY_SOURCES : app === 'senses' ? MUSIC_LIBRARY_SOURCES : null;
  if (!sources) return { flags: [], checked: false };
  const flags = [], files = {};
  for (const [source, flag] of sources) {
    const file = join(nativeDirFor(selfRoot), source);
    if (!existsSync(file)) continue;
    const r = await run('xcrun', ['swiftc', '-typecheck', '-parse-as-library', '-swift-version', '5', '-target', target, ...sdkFlags, '-D', flag, file], { timeout: 120000 });
    const firstError = String((r.stdout ?? '') + (r.stderr ?? '')).split('\n').find(l => /error:/.test(l)) ?? null;
    if (r.code === 0) flags.push('-D', flag);
    files[flag] = r.code === 0 ? { compiled: true } : { compiled: false, firstError: firstError ? scrub(firstError).slice(0, 300) : null };
  }
  return Object.keys(files).length ? { flags, checked: true, files } : { flags: [], checked: false };
}
/** v6.8.8.10 s2 (Gate A): macOS 27.2's pasteboard access setting (Senses/DesktopPasteboardAccess.swift:
 *  `NSPasteboard.accessBehavior`) is a spelling not yet proven on the owner's SDK. The file depends on nothing else in LocAI
 *  Senses, so it is typechecked by itself first; only if it compiles is `-D LOCAI_PASTEBOARD_ACCESS` passed. A wrong spelling
 *  can never stop LocAI Senses building: the clipboard read then cannot tell "always deny" itself (macOS still decides). */
export const PASTEBOARD_ACCESS_SOURCE = 'Senses/DesktopPasteboardAccess.swift';
export async function pasteboardAccessFlags(selfRoot, app, sdkFlags, target, run) {
  if (app !== 'senses') return { flags: [], checked: false };
  const file = join(nativeDirFor(selfRoot), PASTEBOARD_ACCESS_SOURCE);
  if (!existsSync(file)) return { flags: [], checked: false };
  const r = await run('xcrun', ['swiftc', '-typecheck', '-parse-as-library', '-swift-version', '5', '-target', target, ...sdkFlags, '-D', 'LOCAI_PASTEBOARD_ACCESS', file], { timeout: 120000 });
  const firstError = String((r.stdout ?? '') + (r.stderr ?? '')).split('\n').find(l => /error:/.test(l)) ?? null;
  return r.code === 0 ? { flags: ['-D', 'LOCAI_PASTEBOARD_ACCESS'], checked: true, compiled: true } : { flags: [], checked: true, compiled: false, firstError: firstError ? scrub(firstError).slice(0, 300) : null };
}
/** v6.8.8.6 session 5A (F3): Apple Vision's table reading (Senses/VisionTables.swift) uses spellings not yet proven on the
 *  owner's SDK. The file depends on nothing else in LocAI Senses, so it is typechecked by itself first; only if it compiles
 *  is `-D LOCAI_VISION_TABLES` passed. A wrong spelling can never stop LocAI Senses building: recognizeTable then answers
 *  "tables-not-compiled". */
export const VISION_TABLES_SOURCE = 'Senses/VisionTables.swift';
export async function visionTablesFlags(selfRoot, app, target, run) {
  if (app !== 'senses') return { flags: [], checked: false };
  const file = join(nativeDirFor(selfRoot), VISION_TABLES_SOURCE);
  if (!existsSync(file)) return { flags: [], checked: false };
  const r = await run('xcrun', ['swiftc', '-typecheck', '-parse-as-library', '-swift-version', '5', '-target', target, '-D', 'LOCAI_VISION_TABLES', file], { timeout: 120000 });
  const firstError = String((r.stdout ?? '') + (r.stderr ?? '')).split('\n').find(l => /error:/.test(l)) ?? null;
  return r.code === 0 ? { flags: ['-D', 'LOCAI_VISION_TABLES'], checked: true, compiled: true } : { flags: [], checked: true, compiled: false, firstError: firstError ? scrub(firstError).slice(0, 300) : null };
}
/** v6.8.8.1 B9 (F11): the first word's own audio range (`.audioTimeRange` on a live result) is read with a spelling not yet
 *  proven on the owner's SDK. It is typechecked by itself first; only if it compiles is `-D LOCAI_SPEECH_TIME_RANGE` passed
 *  to LocAI Voice, so a wrong spelling can never stop it building (it then keeps the result's overall range, as before). */
export const SPEECH_TIME_RANGE_CHECK_SOURCE = ['import CoreMedia', 'import Speech', '@available(macOS 26.0, *)',
  'func locaiFirstWordStart(_ r: SpeechTranscriber.Result) -> Double? {',
  '    for run in r.text.runs { if let tr = run[AttributeScopes.SpeechAttributes.TimeRangeAttribute.self] { return tr.start.seconds } }',
  '    return nil', '}', ''].join('\n');
export async function speechTimeRangeFlags(selfRoot, app, target, run) {
  if (app !== 'voice') return { flags: [], checked: false };
  const dir = join(outDirFor(selfRoot), 'build'); mkdirSync(dir, { recursive: true });
  const file = join(dir, 'speech-time-range-check.swift');
  writeFileSync(file, SPEECH_TIME_RANGE_CHECK_SOURCE);
  const r = await run('xcrun', ['swiftc', '-typecheck', '-swift-version', '5', '-target', target, file], { timeout: 120000 });
  rmSync(file, { force: true });
  const firstError = String((r.stdout ?? '') + (r.stderr ?? '')).split('\n').find(l => /error:/.test(l)) ?? null;
  return r.code === 0 ? { flags: ['-D', 'LOCAI_SPEECH_TIME_RANGE'], checked: true, compiled: true } : { flags: [], checked: true, compiled: false, firstError: firstError ? scrub(firstError).slice(0, 300) : null };
}
/** v6.8.8.9 s8 (A4): the transcriber's own confidence for its words (`.transcriptionConfidence` on a result, read per run)
 *  is a spelling not yet proven on the owner's SDK. It is typechecked by itself first; only if it compiles is
 *  `-D LOCAI_SPEECH_CONFIDENCE` passed to LocAI Voice, so a wrong spelling never stops it building (it then reports no
 *  confidence, and the build record says so: `speechConfidence.compiled`). */
export const SPEECH_CONFIDENCE_CHECK_SOURCE = ['import Speech', '@available(macOS 26.0, *)',
  'func locaiOptions() -> Set<SpeechTranscriber.ResultAttributeOption> { [.audioTimeRange, .transcriptionConfidence] }',
  '@available(macOS 26.0, *)',
  'func locaiLeastConfidence(_ r: SpeechTranscriber.Result) -> Double? {',
  '    var least: Double? = nil',
  '    for run in r.text.runs { if let c = run[AttributeScopes.SpeechAttributes.ConfidenceAttribute.self] { least = min(least ?? c, c) } }',
  '    return least', '}', ''].join('\n');
export async function speechConfidenceFlags(selfRoot, app, target, run) {
  if (app !== 'voice') return { flags: [], checked: false };
  const dir = join(outDirFor(selfRoot), 'build'); mkdirSync(dir, { recursive: true });
  const file = join(dir, 'speech-confidence-check.swift');
  writeFileSync(file, SPEECH_CONFIDENCE_CHECK_SOURCE);
  const r = await run('xcrun', ['swiftc', '-typecheck', '-swift-version', '5', '-target', target, file], { timeout: 120000 });
  rmSync(file, { force: true });
  const firstError = String((r.stdout ?? '') + (r.stderr ?? '')).split('\n').find(l => /error:/.test(l)) ?? null;
  return r.code === 0 ? { flags: ['-D', 'LOCAI_SPEECH_CONFIDENCE'], checked: true, compiled: true } : { flags: [], checked: true, compiled: false, firstError: firstError ? scrub(firstError).slice(0, 300) : null };
}
export const OS_UPGRADE_PERMISSION_WARNING = 'macOS or the SDK changed since the last build, so the native apps were rebuilt. With ad-hoc signing, macOS may ask again for microphone, camera, screen recording and other permissions.';

const home = homedir();
const scrub = (s) => String(s ?? '').split(home).join('~').slice(-12000);

function defaultRun(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: opts.timeout ?? 300000, maxBuffer: 8 * 1024 * 1024, env: { PATH: process.env.PATH, HOME: process.env.HOME }, cwd: opts.cwd }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? ''), error: err && typeof err.code !== 'number' ? String(err.message) : null });
    });
  });
}

/** Facts about this Mac and toolchain, each from the real tool (Unknown when a tool is missing). */
export async function toolchainFacts(run = defaultRun) {
  const first = (r) => (r.code === 0 ? (r.stdout || r.stderr).trim().split('\n')[0] : null);
  const [swift, sdk, sdkPath, product, build, identities] = await Promise.all([
    run('swiftc', ['--version']), run('xcrun', ['--show-sdk-version']), run('xcrun', ['--show-sdk-path']),
    run('sw_vers', ['-productVersion']), run('sw_vers', ['-buildVersion']), run('security', ['find-identity', '-p', 'codesigning']),
  ]);
  const identityPresent = identities.code === 0 && identities.stdout.includes(`"${SIGNING_IDENTITY}"`);
  return {
    swiftVersion: first(swift) ?? 'Unknown', sdkVersion: first(sdk) ?? 'Unknown', sdkPath: scrub(first(sdkPath) ?? 'Unknown'),
    macOS: { version: first(product) ?? 'Unknown', build: first(build) ?? 'Unknown' }, arch: osArch(),
    signing: identityPresent
      ? { identity: SIGNING_IDENTITY, mode: 'self-signed', note: 'Permissions should persist across rebuilds (verify in Mac loop A).' }
      : { identity: 'ad-hoc', mode: 'ad-hoc', note: `"${SIGNING_IDENTITY}" was not found, so the bundles are signed ad-hoc: permissions may not persist across rebuilds and macOS may ask again.` },
  };
}

async function buildOne(selfRoot, app, facts, run) {
  const spec = APPS[app], out = outDirFor(selfRoot), started = Date.now();
  const stage = join(out, 'build', spec.bundle), macos = join(stage, 'Contents', 'MacOS');
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(macos, { recursive: true });
  const target = `${osArch() === 'x64' ? 'x86_64' : 'arm64'}-apple-macosx${MIN_MACOS}`;
  const nativeDir = nativeDirFor(selfRoot);
  const sources = spec.sources(nativeDir).map(f => join(nativeDir, f));
  const flags = sdkCompileFlags(facts.sdkVersion);
  const pcc = await pccProfileFlags(selfRoot, app, flags, target, run);   // v6.8.8 P0: the probe-only profile, only if it typechecks
  const turnProfiles = await turnProfileFlags(selfRoot, app, flags, target, run);   // v6.8.8 P1b: the turn profiles, only if they typecheck
  const timeRange = await speechTimeRangeFlags(selfRoot, app, target, run);   // v6.8.8.1 B9: the first word's audio range, only if it typechecks
  const confidence = await speechConfidenceFlags(selfRoot, app, target, run);   // v6.8.8.9 s8 (A4): the transcriber's confidence, only if it typechecks
  const tables = await visionTablesFlags(selfRoot, app, target, run);   // v6.8.8.6 5A F3: Vision's table reading, only if it typechecks
  const toolOrder = await toolOrderFlags(selfRoot, app, flags, target, run);   // v6.8.8.8 s7 O1: the model's order of a turn's calls, only if it typechecks
  const vocabulary = await speechVocabularyFlags(selfRoot, app, flags, target, run);
  const pasteboard = await pasteboardAccessFlags(selfRoot, app, flags, target, run);   // v6.8.8.10 s2 (Gate A): the clipboard's access setting, only if it typechecks   // v6.8.8.8 s8 V5: the words to expect (Voice); s9 Y3: his Music library (Senses); each only if it typechecks
  const compile = await run('swiftc', ['-O', '-swift-version', '5', '-target', target, ...flags, ...pcc.flags, ...turnProfiles.flags, ...timeRange.flags, ...confidence.flags, ...tables.flags, ...toolOrder.flags, ...vocabulary.flags, ...pasteboard.flags, '-module-name', spec.exe, '-o', join(macos, spec.exe), ...sources], { timeout: 600000 });
  const result = { built: false, sourceHash: sourceHash(selfRoot, app), bundleId: spec.id, target, sdkFlags: flags, ...(pcc.checked ? { pccProfile: { compiled: pcc.compiled, ...(pcc.firstError ? { firstError: pcc.firstError } : {}) } } : {}),
    ...(turnProfiles.checked ? { turnProfiles: { compiled: turnProfiles.compiled, ...(turnProfiles.firstError ? { firstError: turnProfiles.firstError } : {}) } } : {}),
    ...(timeRange.checked ? { speechTimeRange: { compiled: timeRange.compiled, ...(timeRange.firstError ? { firstError: timeRange.firstError } : {}) } } : {}),
    ...(confidence.checked ? { speechConfidence: { compiled: confidence.compiled, ...(confidence.firstError ? { firstError: confidence.firstError } : {}) } } : {}),
    ...(tables.checked ? { visionTables: { compiled: tables.compiled, ...(tables.firstError ? { firstError: tables.firstError } : {}) } } : {}),
    ...(toolOrder.checked ? { toolOrder: { compiled: toolOrder.compiled, ...(toolOrder.firstError ? { firstError: toolOrder.firstError } : {}) } } : {}),
    ...(vocabulary.checked ? { [app === 'senses' ? 'musicLibrary' : 'speechVocabulary']: vocabulary.files } : {}),
    ...(pasteboard.checked ? { pasteboardAccess: { compiled: pasteboard.compiled, ...(pasteboard.firstError ? { firstError: pasteboard.firstError } : {}) } } : {}), platform: platformStampOf(facts), compilerExit: compile.code, compilerOutput: scrub(compile.stdout + compile.stderr + (compile.error ?? '')), ms: 0 };
  if (compile.code !== 0) { result.ms = Date.now() - started; result.error = 'Swift compile failed; compilerOutput has the details.'; return result; }
  writeFileSync(join(stage, 'Contents', 'Info.plist'), readFileSync(join(nativeDir, spec.plist)));
  writeFileSync(join(stage, 'Contents', 'PkgInfo'), 'APPL????');
  if (spec.resources) {   // v6.8.7.1: plain resources (LocAI Browser's page scripts), signed with the bundle
    const resDir = join(stage, 'Contents', 'Resources'); mkdirSync(resDir, { recursive: true });
    for (const f of spec.resources(nativeDir)) writeFileSync(join(resDir, f.split('/').pop()), readFileSync(join(nativeDir, f)));
  }
  const sign = await run('codesign', ['--force', '--sign', facts.signing.mode === 'self-signed' ? SIGNING_IDENTITY : '-', '--identifier', spec.id, stage]);
  result.signing = { identity: facts.signing.identity, exit: sign.code, output: scrub(sign.stdout + sign.stderr) };
  if (sign.code !== 0) { result.ms = Date.now() - started; result.error = 'codesign failed; signing.output has the details.'; return result; }
  const final = bundlePath(selfRoot, app);
  /* v6.8.8.11 s2 (Gate 0; GATE_S1, "The review"): the old stamp goes before the app it describes does. The new one is written
     only after the new app is in place, so a build killed in between leaves no stamp (built again next time), never the old
     build's stamp beside the new app, which an exact revert of the sources would have read as fresh. */
  rmSync(stampPath(selfRoot, app), { force: true });
  rmSync(final, { recursive: true, force: true });
  renameSync(stage, final);
  const verify = await run('codesign', ['-dv', '--verbose=2', '-r-', final]);
  result.codesignDetails = scrub(verify.stdout + verify.stderr).split('\n').filter(l => /^(Identifier|Authority|TeamIdentifier|Signature|CDHash|designated)/.test(l) || l.startsWith('# designated')).slice(0, 12);
  writeFileSync(stampPath(selfRoot, app), JSON.stringify({ sourceHash: result.sourceHash, ...platformStampOf(facts), sdk27Enabled: flags.length > 0 }) + '\n');
  result.built = true; result.ms = Date.now() - started; result.bundlePath = scrub(final);
  return result;
}

/** Merge one section into .locai/native/report.json without disturbing the others. */
export function writeReportSection(selfRoot, key, value) {
  const path = join(outDirFor(selfRoot), 'report.json');
  mkdirSync(dirname(path), { recursive: true });
  let report = {};
  try { report = JSON.parse(readFileSync(path, 'utf8')); } catch { report = {}; }
  report.schema = 'locai-native-report/1';
  report.locaiVersion = JSON.parse(readFileSync(join(selfRoot, 'package.json'), 'utf8')).version;
  report[key] = value;
  report.updatedAt = new Date().toISOString();
  writeFileSync(path, JSON.stringify(report, null, 2) + '\n');
  return path;
}

/* v6.8.8.10 s2 (B3). Cause (the .9 close report, part A, R5): a build that skipped an unchanged app wrote its entry afresh
   ({built, skipped, …}), so the last compile's own checks (whether each unproven spelling compiled: speechConfidence,
   speechTimeRange, speechVocabulary, musicLibrary, toolOrder, visionTables, turnProfiles, pccProfile, pasteboardAccess) were
   lost from report.json, and the probe read them as never checked. A skipped app now keeps them from the last report, only
   when that report's entry is of the same sources (its sourceHash). */
export const COMPILE_CHECK_KEYS = Object.freeze(['speechConfidence', 'speechTimeRange', 'speechVocabulary', 'musicLibrary', 'toolOrder', 'visionTables', 'turnProfiles', 'pccProfile', 'pasteboardAccess', 'sdkFlags', 'target']);
/** The last build's compile checks for this app, when they are of these sources; else {}. Never throws. */
export function keptCompileChecks(selfRoot, app, hash) {
  let last = null;
  try { last = JSON.parse(readFileSync(join(outDirFor(selfRoot), 'report.json'), 'utf8'))?.build?.apps?.[app] ?? null; } catch { return {}; }
  if (!last || typeof last !== 'object' || !hash || last.sourceHash !== hash) return {};
  return Object.fromEntries(COMPILE_CHECK_KEYS.filter(k => last[k] !== undefined).map(k => [k, last[k]]));
}
/** Build both bundles (or the named ones) when their sources changed. Never throws; the report says what happened. */
export async function buildNative({ selfRoot, force = false, apps = Object.keys(APPS), run = defaultRun, platform = process.platform } = {}) {
  const at = new Date().toISOString();
  if (platform !== 'darwin') {
    const report = { at, ok: false, reason: 'The native bundles build only on macOS (Command Line Tools). Nothing was built.', apps: {} };
    writeReportSection(selfRoot, 'build', report);
    return report;
  }
  const facts = await toolchainFacts(run);
  const report = { at, ok: true, toolchain: facts, apps: {} };
  const platformNow = platformStampOf(facts);
  for (const app of apps) {
    const fresh = freshness(selfRoot, app, platformNow), why = staleReason(selfRoot, app, platformNow);
    if (!force && fresh === 'fresh') { const hash = sourceHash(selfRoot, app); report.apps[app] = { built: true, skipped: true, reason: 'sources unchanged', sourceHash: hash, bundleId: APPS[app].id, ...keptCompileChecks(selfRoot, app, hash) }; continue; }
    report.apps[app] = { ...(await buildOne(selfRoot, app, facts, run)), ...(why && why !== 'unstamped' ? { rebuildReason: why } : {}) };
    // v6.8.6 Gate G: an OS or SDK upgrade rebuilt the apps; ad-hoc-signed bundles may be asked about permissions again.
    if (why === 'os' || why === 'sdk') report.warnings = [...new Set([...(report.warnings ?? []), OS_UPGRADE_PERMISSION_WARNING])];
    if (!report.apps[app].built) report.ok = false;
  }
  writeReportSection(selfRoot, 'build', report);
  return report;
}

if (process.argv[1] && /[\\/]tai-native[\\/]build\.mjs$/.test(process.argv[1])) {
  const selfRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const force = process.argv.includes('--force');
  const only = process.argv.filter(a => Object.keys(APPS).includes(a));
  const report = await buildNative({ selfRoot, force, apps: only.length ? only : Object.keys(APPS) });
  for (const [app, r] of Object.entries(report.apps)) console.log(`${app}: ${r.built ? (r.skipped ? 'up to date' : `built in ${r.ms} ms`) : `FAILED — ${r.error}`}`);
  // v6.8.6.4 Gate 8: a failed compile prints its first error lines (already scrubbed of home paths), so a CI log shows
  // why without downloading report.json.
  for (const [app, r] of Object.entries(report.apps)) if (!r.built && r.compilerOutput) console.log(`${app} compiler errors:\n${String(r.compilerOutput).split('\n').filter(l => /error:/.test(l)).slice(0, 15).join('\n')}`);
  if (report.toolchain) console.log(`signing: ${report.toolchain.signing.identity} — ${report.toolchain.signing.note}`);
  if (!report.ok) { console.error(report.reason ?? 'Build failed. Upload .locai/native/report.json.'); process.exit(1); }
}
