import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
/** Read the installed SDK's actual declarations before choosing image/profile APIs.
 * This is discovery only; it never runs a model or grants capture/execution authority. */
export async function run(ctx) {
  const sdk = ctx.exec('xcrun', ['--show-sdk-path']);
  if (sdk.status !== 0) return { status: 'not-run', code: 'SDK_UNAVAILABLE' };
  const moduleDir = join(String(sdk.stdout).trim(), 'System/Library/Frameworks/FoundationModels.framework/Modules/FoundationModels.swiftmodule');
  let text;
  try {
    const name = readdirSync(moduleDir).find(n => n.startsWith('arm64') && n.endsWith('.swiftinterface') && !n.includes('.private.'));
    if (!name) return { status: 'not-run', code: 'SDK_INTERFACE_UNAVAILABLE' };
    text = readFileSync(join(moduleDir, name), 'utf8');
  } catch { return { status: 'not-run', code: 'SDK_INTERFACE_UNREADABLE' }; }
  const lines = text.split('\n').filter(line => /image|profile|contextSize|contextWindow|tokenCount|instructions|transcript/i.test(line));
  const dir = join(ctx.root, '.locai/probe/logs'); mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, 'hands-sdk-declarations.txt'), ['SDK declaration excerpts only; not runtime acceptance.', ...lines].join('\n'), { mode: 0o600 });
  return { status: 'not-run', code: 'SDK_DISCOVERED_NATIVE_FEATURES_PENDING', metrics: {
    declarationsRead: true, matchingLines: lines.length,
    contextSizeDeclared: /\bcontextSize\b/.test(text), imageDeclarationMentioned: /\b(?:CGImage|CVPixelBuffer|ImageContent)\b|struct Image\b/.test(text),
    profileDeclarationMentioned: /\b(?:DynamicProfile|Profile)\b/.test(text),
    nativeImageRuntimeVerified: false, nativeProfileRuntimeVerified: false,
  } };
}
