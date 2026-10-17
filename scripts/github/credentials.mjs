import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {GitHubFault} from './service.mjs';
/** Native dialog writes Keychain directly. Secret reads use fd3, never stdout/stderr/argv/env. */
export function createKeychainStore({platform=process.platform,spawnImpl=spawn}={}) {
 function helper(action,review=null){if(platform!=='darwin')return Promise.reject(new GitHubFault('unsupported',503));return new Promise((resolve,reject)=>{let bytes=Buffer.alloc(0);const child=spawnImpl('/usr/bin/swift',[fileURLToPath(new URL('./keychain.swift',import.meta.url)),action],{stdio:[(action==='approve'||action==='approve-publish')?'pipe':'ignore','ignore','ignore','pipe'],env:{PATH:'/usr/bin:/bin'}});if((action==='approve'||action==='approve-publish'))child.stdin.end(JSON.stringify(review));const timer=setTimeout(()=>{child.kill();reject(new GitHubFault('not_connected',401));},action!=='read'?120000:15000);timer.unref?.();child.stdio[3].on('data',c=>{bytes=Buffer.concat([bytes,c]);if(bytes.length>4096){bytes.fill(0);child.kill();}});child.on('error',()=>{clearTimeout(timer);reject(new GitHubFault('not_connected',401));});child.on('close',code=>{clearTimeout(timer);if(code!==0)return reject(new GitHubFault('not_connected',401));const result=action==='read'?bytes.toString():'connected';bytes.fill(0);resolve(result);});});}
 return {read:()=>helper('read'),connect:()=>helper('connect'),approve:review=>helper('approve',review),approvePublish:review=>helper('approve-publish',review)};
}
