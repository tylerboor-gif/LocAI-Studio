// Probe (os-check): the OS build and the toolchain that builds LocAI's native apps. A newer macOS or Command Line Tools
// that is not installed yet is the usual first failure after an upgrade, so say so. Numbers, booleans and codes only.
// Any macOS 26 or later is supported; nothing here knows a 27-only feature.
const num = s => { const n = Number.parseInt(String(s ?? ''), 10); return Number.isFinite(n) ? n : null; };
const ver = (s, re) => { const m = re.exec(String(s ?? '')); return m ? [num(m[1]), num(m[2] ?? '0')] : [null, null]; };

export async function run(ctx) {
  const exec = ctx.exec ?? (() => ({ status: 1, stdout: '' }));
  const out = (cmd, args) => { const r = exec(cmd, args); return r?.status === 0 ? String(r.stdout ?? '').trim() : null; };
  const productVersion = out('sw_vers', ['-productVersion']), build = out('sw_vers', ['-buildVersion']);
  if (!productVersion) return { status: 'not-run', code: 'NOT_MACOS' };
  const [major, minor] = ver(productVersion, /^(\d+)\.?(\d+)?/);
  const patch = num(String(productVersion).split('.')[2] ?? '0');
  const sdk = out('xcrun', ['--show-sdk-version']);
  const swift = out('swiftc', ['--version']);
  const clt = out('xcode-select', ['-p']);
  const [sdkMajor, sdkMinor] = ver(sdk, /^(\d+)\.?(\d+)?/);
  const [swiftMajor, swiftMinor] = ver(swift, /Swift version (\d+)\.?(\d+)?/);
  const metrics = { osMajor: major ?? 0, osMinor: minor ?? 0, osPatch: patch ?? 0, darwinMajor: num(String(build ?? '').slice(0, 2)) ?? 0,
    supported: major !== null && major >= 26, cltPresent: !!clt, toolchainWorks: !!sdk && !!swift,
    ...(sdkMajor !== null ? { sdkMajor, sdkMinor } : {}), ...(swiftMajor !== null ? { swiftMajor, swiftMinor } : {}) };
  if (!metrics.supported) return { status: 'fail', code: 'OS_BELOW_26', metrics };
  // `xcrun` or `swiftc` failing right after an upgrade means the Command Line Tools need reinstalling (docs/OS_UPGRADE.md step 3).
  if (!metrics.toolchainWorks) return { status: 'fail', code: 'TOOLCHAIN_NEEDS_REINSTALL', metrics };
  return { status: 'pass', code: 'OK', metrics };
}
