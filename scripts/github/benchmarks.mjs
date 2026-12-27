// v6.9 session 3 (B2): how long a workflow's runs really took, for Test Bench › GitHub Actions. READ ONLY on GitHub: finished runs, their
// jobs, a sandbox run's log up to the one line that says how many test files its quick lane took, and the small plan a running one
// uploads (.github/workflows/sandbox-ci.yml, "Plan quick lane"). A finished run does not change, so each is read once and kept in
// `.locai/github/actions-benchmarks.json`. Times and counts only: no title, branch, commit or line of a log is kept.
// Launcher-side; the page has its own half (src/utils/actionsRuns.ts) and imports nothing from here.
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {inflateRawSync} from 'node:zlib';
import {GitHubFault} from './service.mjs';
import {WORKFLOW_FILE} from './workflows.mjs';

export const SCHEMA='locai-actions-benchmarks/1';
/** The workflow whose length depends on how many test files its quick lane runs. */
export const LANE_WORKFLOW='sandbox-ci.yml';
export const LOOK_BACK=30,KEEP=200,MAX_NEW=8,PLAN_ZIP_LIMIT=256*1024,PLAN_JSON_LIMIT=16*1024;
const AT_ONCE=4,LOG_LIMIT=8*1024*1024;
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=100_000?v:null;

/** The lane's own first line: "━━ quick lane: 520 files in one queue for 3 lane processes at once (…), then 9 alone ━━". */
export const LANE_LINE=/quick lane:\s+(\d+)\s+files in one queue[\s\S]*?then\s+(\d+)\s+alone/i;
/** A focus run names its files instead, in the step's environment as GitHub prints it (empty on every other run). */
const FOCUS_LINE=/^\s+LOCAI_FOCUS_FILES:\s+(\S.*)$/;
/** What one line of a sandbox run's log says of its size, or null. The first line that says anything is the answer: the lane repeats its
 *  own line while it works, and tests print lines like it. Pure. */
export function sizeOfLine(line){
 const lane=LANE_LINE.exec(line);if(lane){const queue=Number(lane[1]),serial=Number(lane[2]);return {files:queue+serial,focus:false};}
 const focus=FOCUS_LINE.exec(line);return focus?{files:new Set(focus[1].split(/[\s,]+/).filter(Boolean)).size,focus:true}:null;
}
/** How long jobs worked: from start to end, time with two at once counted once, and time with none (a wait for a machine) not at all. Pure. */
export function workedMs(jobs){
 const spans=jobs.filter(j=>j.status==='completed'&&j.conclusion!=='skipped').map(j=>[Date.parse(j.startedAt??''),Date.parse(j.completedAt??'')]).filter(([a,b])=>Number.isFinite(a)&&b>a).sort((x,y)=>x[0]-y[0]);
 let total=0,to=-Infinity;for(const [a,b] of spans){if(b>to){total+=b-Math.max(a,to);to=b;}}return total||null;
}
/** A run that ended by itself. A cancelled, skipped or stale one says nothing about how long a run takes. */
export const counts=run=>run?.status==='completed'&&(run.conclusion==='success'||run.conclusion==='failure');

/** One small file out of a ZIP held in memory: nothing is written, and it never grows past `limit`. Null when it is not there or not readable. Pure. */
export function readZipEntry(zip,name,limit=PLAN_JSON_LIMIT){
 try{
  let end=zip.length-22;while(end>=0&&zip.readUInt32LE(end)!==0x06054b50)end--;if(end<0)return null;
  let at=zip.readUInt32LE(end+16);
  for(let n=zip.readUInt16LE(end+10);n>0;n--){
   if(zip.readUInt32LE(at)!==0x02014b50)return null;
   const method=zip.readUInt16LE(at+10),packed=zip.readUInt32LE(at+20),size=zip.readUInt32LE(at+24),nameLength=zip.readUInt16LE(at+28),local=zip.readUInt32LE(at+42);
   if(zip.toString('utf8',at+46,at+46+nameLength)===name){
    if(size>limit||packed>limit||zip.readUInt32LE(local)!==0x04034b50)return null;
    const from=local+30+zip.readUInt16LE(local+26)+zip.readUInt16LE(local+28),body=zip.subarray(from,from+packed);
    return method===0?Buffer.from(body):method===8?inflateRawSync(body,{maxOutputLength:limit}):null;
   }
   at+=46+nameLength+zip.readUInt16LE(at+30)+zip.readUInt16LE(at+32);
  }
 }catch{/* not a ZIP this reads */}
 return null;
}
const NO_PLAN=Object.freeze({files:null,queue:null,serial:null,expectedMs:null,focus:null});
const planOf=p=>{const files=count(p?.files);return files===null?null:{files,queue:count(p.queue),serial:count(p.serial),expectedMs:Number.isFinite(p.expectedMs)&&p.expectedMs>=0?Math.round(p.expectedMs):null,focus:p.focus===true};};

const whole=r=>r&&/^[1-9]\d{0,19}$/.test(r.id)&&WORKFLOW_FILE.test(r.workflow)&&Number.isFinite(r.jobMs)&&Number.isFinite(Date.parse(r.createdAt));
export function createBenchmarks({service,file,maxNew=MAX_NEW}={}){
 const plans=new Map(),going=new Map(),unreadable=new Set();
 let kept=null;
 const all=()=>{if(!kept){let read=null;try{read=JSON.parse(readFileSync(file,'utf8'));}catch{/* none yet, or not readable: read again from GitHub */}kept=new Map((read?.schema===SCHEMA&&Array.isArray(read.runs)?read.runs:[]).filter(whole).map(r=>[r.id,r]));}return kept;};
 const save=()=>{
  const runs=[...all().values()].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,KEEP);kept=new Map(runs.map(r=>[r.id,r]));
  try{mkdirSync(dirname(file),{recursive:true});const part=`${file}.${process.pid}.part`;writeFileSync(part,JSON.stringify({schema:SCHEMA,runs}),{mode:0o600});renameSync(part,file);}catch{/* kept in memory; read again after a restart */}
 };
 const same=run=>{const r=all().get(run.id);return !!r&&r.attempt===run.attempt;};   // tried again on GitHub: read again
 async function measure(run){
  const jobs=await service.actionsRunJobs(run.id),jobMs=workedMs(jobs);
  const probe=jobs.flatMap(j=>j.steps).find(s=>/^Probe stage /.test(s.name)),probeMs=Date.parse(probe?.completedAt??'')-Date.parse(probe?.startedAt??'');
  let size=null;
  if(run.workflow===LANE_WORKFLOW&&jobs[0]){try{await service.readJobLog(jobs[0].id,l=>{size=sizeOfLine(l);return !!size;},{limitBytes:LOG_LIMIT});}catch(e){if(!(e instanceof GitHubFault&&e.status===404))throw e;/* GitHub has thrown the log away: its time still counts */}}
  return {id:run.id,workflow:run.workflow,event:run.event,attempt:run.attempt,conclusion:run.conclusion,createdAt:run.createdAt,jobMs:jobMs??0,probeMs:Number.isFinite(probeMs)?probeMs:null,files:size?.files??null,focus:size?.focus??false};
 }
 async function refresh(workflow){
  let runs;try{runs=(await service.actionsRuns({workflow,status:'completed',perPage:LOOK_BACK})).filter(r=>counts(r)&&r.workflow===workflow&&r.createdAt);}catch{return {pending:0};}   // GitHub does not answer: what is kept stands
  const missing=runs.filter(r=>!same(r)&&!unreadable.has(`${r.id}:${r.attempt}`)),now=missing.slice(0,maxNew);let done=0,added=0,stop=false;
  const next=async()=>{for(let run;!stop&&(run=now.shift());){try{all().set(run.id,await measure(run));added++;done++;}
   /* One run GitHub no longer has, or tells wrongly, is passed over until the launcher starts again; a limit, a refusal or a lost line ends this look. */
   catch(e){if(e instanceof GitHubFault&&(e.status===404||e.status===502)){unreadable.add(`${run.id}:${run.attempt}`);done++;}else stop=true;}}};
  await Promise.all(Array.from({length:AT_ONCE},next));
  if(added)save();
  return {pending:missing.length-done};
 }
 return {
  /** This workflow's finished runs, newest first, and how many are still to be read (at most `maxNew` are read per call). */
  async read(workflow){
   if(!WORKFLOW_FILE.test(String(workflow??'')))throw new GitHubFault('invalid',400);
   if(!going.has(workflow))going.set(workflow,refresh(workflow).finally(()=>going.delete(workflow)));
   const {pending}=await going.get(workflow);
   return {runs:[...all().values()].filter(r=>r.workflow===workflow).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)),pending};
  },
  /** How many test files a run plans to run, once it has said so. Until then, and for a workflow that never does, `files` is null. */
  async plan(id){
   const run=String(id??'');if(!/^[1-9]\d{0,19}$/.test(run))throw new GitHubFault('invalid',400);
   if(plans.has(run))return plans.get(run);
   try{
    const zip=await service.artifactZip(run,`locai-plan-${run}`,PLAN_ZIP_LIMIT),text=zip&&readZipEntry(zip,'plan-size.json'),plan=text?planOf(JSON.parse(text.toString('utf8'))):null;
    if(!plan)return NO_PLAN;
    if(plans.size>=50)plans.delete(plans.keys().next().value);plans.set(run,plan);return plan;
   }catch{return NO_PLAN;}
  },
 };
}
