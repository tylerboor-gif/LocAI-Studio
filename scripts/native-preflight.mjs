import { buildNative } from './tai-native/build.mjs';
export async function nativePreflight({selfRoot,platform=process.platform,build=buildNative,log=console.log}={}){
 if(platform!=='darwin'){log('Native macOS compilation unsupported on this platform; not executed.');return {supported:false,executed:false};}
 const report=await build({selfRoot,platform});if(!report.ok)throw new Error(report.reason??Object.values(report.apps).map(a=>a.error).filter(Boolean).join('; '));
 log('Native components ready (unchanged source/platform stamps reused).');return {supported:true,executed:true,report};
}
