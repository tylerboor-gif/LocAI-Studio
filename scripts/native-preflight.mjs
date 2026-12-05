import { buildNative } from './tai-native/build.mjs';

const NAMES = { voice: 'LocAI Voice', senses: 'LocAI Senses', browser: 'LocAI Browser', shape: 'LocAI Shape' };
const WHY = { sources: 'its sources changed', os: 'macOS changed', sdk: 'the SDK changed', compiler: 'the compiler changed', 'sdk-features': 'the SDK features changed' };
const nameOf = (app) => NAMES[app] ?? app;

/** v6.8.8.6 session 2 Gate H: the line says what this run built and what it reused, from the build report itself. */
export function readyLine(report) {
  const apps = Object.entries(report?.apps ?? {});
  const built = apps.filter(([, r]) => r.built && !r.skipped);
  const reused = apps.filter(([, r]) => r.skipped);
  if (!apps.length) return 'Native components ready: no app was asked for.';
  const parts = [];
  if (built.length) parts.push(`built ${built.map(([a, r]) => `${nameOf(a)} (${typeof r.ms === 'number' ? `${r.ms} ms` : 'time not recorded'}${r.rebuildReason && WHY[r.rebuildReason] ? `, ${WHY[r.rebuildReason]}` : ''})`).join(', ')}`);
  if (reused.length) parts.push(`${reused.map(([a]) => nameOf(a)).join(', ')} unchanged, reused`);
  return `Native components ready: ${parts.join('; ')}.`;
}

export async function nativePreflight({selfRoot,platform=process.platform,build=buildNative,log=console.log}={}){
 if(platform!=='darwin'){log('Native macOS compilation unsupported on this platform; not executed.');return {supported:false,executed:false};}
 const report=await build({selfRoot,platform});if(!report.ok)throw new Error(report.reason??Object.values(report.apps).map(a=>a.error).filter(Boolean).join('; '));
 log(readyLine(report));return {supported:true,executed:true,report};
}
