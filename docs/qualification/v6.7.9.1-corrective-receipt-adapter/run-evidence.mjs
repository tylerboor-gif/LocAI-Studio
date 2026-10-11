import {spawn} from 'node:child_process';
import {writeFileSync,createWriteStream} from 'node:fs';
import {candidateIdentity} from '../scripts/release-package.mjs';
const [name,...command]=process.argv.slice(2),base='docs/qualification/v6.7.9.1-corrective-final/',log=base+name+'.log',evidence=base+name+'.assertions.jsonl';
writeFileSync(evidence,'');const startedAt=new Date().toISOString(),candidate=candidateIdentity(process.cwd());const output=createWriteStream(log);
const child=spawn(command[0],command.slice(1),{env:{...process.env,LOCAI_EVIDENCE_FILE:evidence},stdio:['ignore','pipe','pipe']});
child.stdout.on('data',d=>output.write(d));child.stderr.on('data',d=>output.write(d));
child.on('close',exitCode=>{output.end();writeFileSync(base+name+'.receipt.json',JSON.stringify({name,command,startedAt,finishedAt:new Date().toISOString(),exitCode,log,evidence,candidate},null,2)+'\n');console.log(name+' exit '+exitCode+' · '+log);process.exitCode=exitCode;});
