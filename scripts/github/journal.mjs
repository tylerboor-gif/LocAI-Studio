import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {dirname} from 'node:path';
/** No credentials. Atomic local receipt journal, outside contained candidate source. */
export function fileJournal(path){let data={};try{data=JSON.parse(readFileSync(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw new Error('GitHub journal is unreadable; publishing is blocked.');}return {get:id=>data[id],set(id,value){data={...data,[id]:value};mkdirSync(dirname(path),{recursive:true,mode:0o700});writeFileSync(path+'.tmp',JSON.stringify(data),{mode:0o600});renameSync(path+'.tmp',path);}};}
export function memoryJournal(){const data=new Map();return {get:id=>data.get(id),set:(id,v)=>data.set(id,structuredClone(v))};}
