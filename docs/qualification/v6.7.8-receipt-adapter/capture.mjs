import {spawn} from 'node:child_process';
import {writeFileSync,createWriteStream,mkdirSync} from 'node:fs';
import {candidateIdentity} from '../scripts/release-package.mjs';
const name=process.argv[2],dir='docs/qualification/v6.7.8-targeted';mkdirSync(dir,{recursive:true});
const command=process.argv.length>3?process.argv.slice(3):name.startsWith('full-tests')?['npm','test']:name.startsWith('build')?['npm','run','build']:['npx','tsc','-b','--pretty','false'];
const log=`${dir}/${name}.log`,evidence=`${dir}/${name}.assertions.jsonl`;writeFileSync(evidence,'');const stream=createWriteStream(log);const startedAt=new Date().toISOString();const {sha256,fileCount}=candidateIdentity(process.cwd());const identity={sha256,fileCount};
const run=spawn(command[0],command.slice(1),{cwd:process.cwd(),env:{...process.env,LOCAI_EVIDENCE_FILE:process.cwd()+'/'+evidence,NO_COLOR:'1'},stdio:['ignore','pipe','pipe']});
run.stdout.on('data',b=>stream.write(b));run.stderr.on('data',b=>stream.write(b));run.on('error',e=>stream.write(String(e)));
run.on('close',code=>{stream.end();const result={name,command,startedAt,finishedAt:new Date().toISOString(),exitCode:code??1,log,evidence,candidate:identity};writeFileSync(`${dir}/${name}.receipt.json`,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));process.exit(code??1);});
