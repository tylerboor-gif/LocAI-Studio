import { parseRuntimeManifest, RUNTIME_MANIFEST_FILE } from './runtimeAuthority';
import type { DeclarableCapability } from './artifactCapabilities';
/** Explicit guest call shapes only; declarations never grant host authority. */
export function usedRuntimeCapabilities(files: Array<{ name: string; text: string }>): DeclarableCapability[] {
  const code = files.filter(f => /\.(html?|[cm]?js|tsx?)$/i.test(f.name)).map(f => f.text).join('\n');
  const shapes: Array<[DeclarableCapability, RegExp]> = [
    ['state.read', /\blocai\s*\.\s*state\s*\.\s*read\s*\(/],
    ['state.write', /\blocai\s*\.\s*state\s*\.\s*write\s*\(/],
    ['model.invoke', /\blocai\s*\.\s*invokeModel\s*\(/],
    ['tool.invoke', /\blocai\s*\.\s*invokeTool\s*\(/],
    ['file.read', /\blocai\s*\.\s*readFile\s*\(/],
  ];
  const caps = shapes.filter(([, re]) => re.test(code)).map(([cap]) => cap);
  for (const cap of ['state.read', 'state.write'] as const) if (new RegExp('locaiArtifact\\s*\\.\\s*request\\s*\\(\\s*[\"\']' + cap.replace('.', '\\.') + '[\"\']').test(code) && !caps.includes(cap)) caps.push(cap);
  return caps;
}
export function declaredStateCapabilities(files: Array<{ name: string; text: string }>): Array<'state.read' | 'state.write'> {
  const runtime = files.find(f => f.name === RUNTIME_MANIFEST_FILE);
  const declared = runtime ? parseRuntimeManifest(runtime.text)?.capabilities ?? [] : usedRuntimeCapabilities(files);
  return declared.filter((c): c is 'state.read' | 'state.write' => c === 'state.read' || c === 'state.write');
}
