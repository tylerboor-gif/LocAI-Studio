import {Readable} from 'node:stream';
import {createGitHubService,API_ROOT} from '../../scripts/github/service.mjs';
import {createGitHubMutations} from '../../scripts/github/mutations.mjs';
import {createGitHubRoutes} from '../../scripts/github/routes.mjs';
import {memoryJournal} from '../../scripts/github/journal.mjs';
export function githubFixture(){
 let revision=1,number=100,commentId=1000;const issues=new Map<number,Record<string,unknown>>(),comments=new Map<number,Array<Record<string,unknown>>>();let offline=false,loseAfterWrite=false;const writes:Array<{method:string;path:string;body:Record<string,unknown>}>=[];
 const stamp=()=>new Date(1792180000000+revision++*1000).toISOString();
 function seed(n:number,title='Fixture issue'){const value={number:n,title,body:'Description\n\n## Acceptance\n- Preserve evidence',state:'open',state_reason:null,updated_at:stamp(),created_at:stamp(),labels:[],milestone:null,assignees:[{login:'owner'}]};issues.set(n,value);comments.set(n,[]);return value;}
 const fetchImpl=async(url:string,init:RequestInit)=>{
  if(!url.startsWith(API_ROOT))throw Error('wrong GitHub namespace');if(offline)throw Error('fixture offline');const u=new URL(url),path=u.pathname.slice(new URL(API_ROOT).pathname.length),method=init.method??'GET';const body=JSON.parse(String(init.body??'{}')) as Record<string,unknown>;let data:unknown;
  if(method!=='GET')writes.push({method,path,body});
  const match=path.match(/^\/issues\/(\d+)(\/comments)?$/),n=match?Number(match[1]):0;
  if(path==='/labels')data=[{id:1,name:'owner-deferred'},{id:2,name:'bug'},{id:3,name:'review'}];
  else if(path==='/milestones')data=[{number:1,title:'vNext',state:'open'}];
  else if(path==='/issues'&&method==='GET'){const rows=[...issues.values()];const state=u.searchParams.get('state');data=rows.filter(i=>state==='all'||state===i.state);}
  else if(path==='/issues'&&method==='POST'){const value=seed(++number,String(body.title));value.body=String(body.body);value.labels=(body.labels as string[]??[]).map(name=>({id:1,name}));value.milestone=body.milestone?{number:body.milestone,title:'vNext'}:null;data=value;}
  else if(match&&issues.has(n)){
   const value=issues.get(n)!;
   if(match[2]){if(method==='GET')data=comments.get(n);else{const c={id:++commentId,body:body.body,user:{login:'owner'},updated_at:stamp()};comments.get(n)!.push(c);value.updated_at=stamp();data=c;}}
   else if(method==='GET')data=value;
   else{for(const [k,v] of Object.entries(body)){value[k]=k==='labels'?(v as string[]).map(name=>({id:1,name})):k==='milestone'?(v?{number:v,title:'vNext'}:null):v;}value.updated_at=stamp();data=value;}
  }else return new Response('{}',{status:404});
  if(method!=='GET'&&loseAfterWrite){loseAfterWrite=false;throw Error('network lost after write');}
  return new Response(JSON.stringify(data));
 };
 const store={read:async()=> 'fixture-only-token',connect:async()=>true};const service=createGitHubService({credentialStore:store,fetchImpl});const journal=memoryJournal();const mutations=createGitHubMutations({service,journal,ownerPresence:async()=>true});const routes=createGitHubRoutes({service,credentialStore:store,mutations});
 const transport:typeof fetch=async(input,init)=>{const url=new URL(String(input).replace('/launcher',''),'http://localhost');const req=Readable.from(init?.body?[Buffer.from(String(init.body))]:[]) as Readable&{headers:Record<string,string>;method:string};req.headers={...Object.fromEntries(new Headers(init?.headers).entries()),host:'127.0.0.1:8890',origin:'http://localhost:5173'};req.method=init?.method??'GET';let status=500,result:unknown;await routes.handle(url,req,(s:number,b:unknown)=>{status=s;result=b;});return new Response(JSON.stringify(result),{status});};
 return {service,mutations,transport,issues,comments,writes,seed,setOffline:(v:boolean)=>{offline=v;},loseNextWrite:()=>{loseAfterWrite=true;}};
}
