import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// Compile only: none of these functions execute, load models, or capture owner data.
export const API_CASES = {
  sessionContextSize: 'func check(_ session: LanguageModelSession) -> Int { session.contextSize }',
  modelContextSize: 'func check() -> Int { SystemLanguageModel.default.contextSize }',
  sessionTokenCount: 'func check(_ session: LanguageModelSession) async throws -> Int { try await session.tokenCount(for: "") }',
  modelTokenCount: 'func check() async throws -> Int { try await SystemLanguageModel.default.tokenCount(for: "") }',
  imageAttachment: 'func check(_ image: CGImage) { let _: Attachment<ImageAttachmentContent> = Attachment(image) }',
  dynamicProfile: 'func check() { _ = LanguageModelSession(profile: LanguageModelSession.Profile { Instructions("") }) }',
};
export async function run(ctx) {
  const sdk = ctx.exec('xcrun', ['--show-sdk-version']);
  if (sdk.status !== 0 || Number.parseInt(String(sdk.stdout),10) < 27) return {status:'not-run',code:'SDK_27_REQUIRED'};
  const dir=join(ctx.root,'.locai/probe/logs/sdk-api');mkdirSync(dir,{recursive:true,mode:0o700});
  const metrics={ cases: Object.keys(API_CASES).length, compiled:0, runtimeExercised:false };
  for(const [name,body] of Object.entries(API_CASES)) {
    const file=join(dir,name+'.swift');
    writeFileSync(file,'import FoundationModels\nimport CoreGraphics\n@available(macOS 27.0, *)\n@MainActor\n'+body+'\n',{mode:0o600});
    const r=ctx.exec('xcrun',['swiftc','-typecheck','-module-cache-path',join(dir,'cache'),file],{timeout:60000});
    metrics[name]=r.status===0; if(metrics[name])metrics.compiled++;
    writeFileSync(join(dir,name+'.txt'),String(r.stderr??'')+'\n'+String(r.stdout??''),{mode:0o600});
  }
  // Negative results identify unsupported candidate bindings; discovery never qualifies runtime integration.
  return {status:'not-run',code:'API_COMPILE_DISCOVERY_RUNTIME_PENDING',metrics};
}
