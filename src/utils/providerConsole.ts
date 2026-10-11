import type { ProviderKey } from '../types';
import type {RawModelRow} from './modelDiscovery';

/** Catalog facts enter discovery only; a list never supplies support or prices. */
export function normalizeConsoleCatalog(payload:unknown):RawModelRow[] {
  if(!payload||typeof payload!=='object')throw new Error('Catalog response is not an object');
  const p=payload as Record<string,any>;
  const rows=Array.isArray(p.data)?p.data:p.data?.models??p.models??p.output?.models;
  if(!Array.isArray(rows))throw new Error('Catalog response has no recognized model list');
  return rows.flatMap((v:unknown)=>{const r=typeof v==='string'?{id:v}:v as Record<string,unknown>;
    if(!r||typeof r!=='object')return [];const id=r.id??r.model_id??r.model;
    if(typeof id!=='string'||!id.trim())return [];
    return [{id,displayName:typeof r.name==='string'?r.name:undefined,
      capabilities:Array.isArray(r.capabilities)?r.capabilities.filter((x):x is string=>typeof x==='string'):undefined,
      raw:typeof r.owned_by==='string'?{owned_by:r.owned_by}:undefined}];});
}

export interface ProviderConsoleConfig { label: string; prefix: string; roots: string[]; exactPaths?: string[]; presets: Array<{path:string;label:string}>; note?:string }
const presets=(...paths:string[])=>paths.map(path=>({path,label:`GET ${path}`}));
export const PROVIDER_CONSOLES: Record<ProviderKey,ProviderConsoleConfig> = {
  xai:{label:'api.x.ai',prefix:'',roots:['/v1/'],presets:presets('/v1/models','/v1/language-models','/v1/image-generation-models','/v1/api-key','/v1/files')},
  openai:{label:'api.openai.com',prefix:'/openai',roots:['/v1/'],presets:presets('/v1/models','/v1/files')},
  anthropic:{label:'api.anthropic.com',prefix:'/anthropic',roots:['/v1/'],presets:presets('/v1/models','/v1/files')},
  gemini:{label:'generativelanguage.googleapis.com',prefix:'/gemini',roots:['/v1beta/'],presets:presets('/v1beta/models')},
  kimi:{label:'api.moonshot.ai',prefix:'/kimi',roots:['/v1/'],presets:presets('/v1/models','/v1/users/me/balance')},
  deepseek:{label:'api.deepseek.com',prefix:'/deepseek',roots:['/v1/','/user/'],presets:presets('/v1/models','/user/balance')},
  zai:{label:'api.z.ai',prefix:'/zai',roots:['/api/paas/v4/'],presets:[],note:'No model/pricing GET endpoint is established by this adapter. Enter a documented read-only path within the provider namespace.'},
  alibaba:{label:'Connected Alibaba deployment',prefix:'',roots:['/api/v1/tasks/'],exactPaths:['/api/v1/models'],presets:presets('/api/v1/models'),note:'Inspect the raw catalog for this configured region and workspace. Provider availability does not establish LocAI support or pricing; no models are registered by this console.'},
};
/** Console credentials can go only to an existing same-origin provider proxy.
 * Decode once and reject encoded syntax too: never let URL normalization change the target. */
export function consoleRequest(provider:ProviderKey,rawPath:string,key:string,prefix?:string,page?:ConsolePage):{url:string;init:RequestInit} {
  const c=PROVIDER_CONSOLES[provider];
  const path=rawPath.trim().startsWith('/')?rawPath.trim():`/${rawPath.trim()}`;
  if (!path || /[\\\s?#:%]/.test(path) || path.startsWith('//') || path.split('/').some(s=>s==='.'||s==='..') || !(c.exactPaths?.includes(path) || c.roots.some(root=>path.startsWith(root)&&path.length>root.length))) throw new Error('Enter a read-only path within this provider’s allowed namespace; hosts, traversal, encoded paths and query credentials are blocked.');
  const proxy=prefix??c.prefix;
  if(provider==='alibaba'?!/^\/alibaba-api\/(?:ap-southeast-1|cn-beijing|us-east-1|ap-northeast-1|eu-central-1|cn-hongkong)\/[A-Za-z0-9_-]+$/.test(proxy):proxy!==c.prefix) throw new Error('The selected provider proxy is unavailable or does not match this console.');
  const headers:Record<string,string>={};
  if(key) { if(provider==='anthropic'){headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';headers['anthropic-dangerous-direct-browser-access']='true';if(path.startsWith('/v1/files'))headers['anthropic-beta']='files-api-2025-04-14';}else if(provider==='gemini')headers['x-goog-api-key']=key;else headers.Authorization=`Bearer ${key}`; }
  const query=page?consolePageQuery(provider,path,page):'';
  return {url:`${proxy}${path}${query}`,init:{method:'GET',headers,redirect:'error'}};
}

export interface ConsolePage { parameter: string; value: string }
const PAGE_PARAMETERS: Partial<Record<ProviderKey,Record<string,string[]>>> = {
  openai:{'/v1/files':['after']},anthropic:{'/v1/models':['after_id'],'/v1/files':['after_id']},gemini:{'/v1beta/models':['pageToken']},
  xai:{'/v1/models':['page_token'],'/v1/files':['after','page_token']},alibaba:{'/api/v1/models':['page_token','next_token','page','page_number']},
};
/** Only exact list presets accept continuation generated from response metadata. */
export function consolePageQuery(provider:ProviderKey,path:string,page:ConsolePage):string {
  if(!PAGE_PARAMETERS[provider]?.[path]?.includes(page.parameter)||!page.value||page.value.length>2048||/[\x00-\x1f\x7f]/.test(page.value))throw new Error('Unsupported provider catalog continuation.');
  return `?${new URLSearchParams({[page.parameter]:page.value}).toString()}`;
}
export function nextConsolePage(provider:ProviderKey,path:string,payload:unknown):ConsolePage|undefined {
  if(!payload||typeof payload!=='object')return;
  const raw=payload as Record<string,unknown>,paging=raw.pagination&&typeof raw.pagination==='object'?raw.pagination as Record<string,unknown>:raw;
  if(paging.has_more===false||paging.hasMore===false)return;
  const fields:Array<[string,string]>=provider==='gemini'?[['nextPageToken','pageToken']]:provider==='anthropic'?[['last_id','after_id']]:provider==='openai'?[['last_id','after']]:[['next_page_token','page_token'],['next_token','next_token'],['next_page','page'],['next_page_number','page_number']];
  for(const [field,parameter] of fields){const value=paging[field];if((typeof value==='string'||typeof value==='number')&&String(value)){const page={parameter,value:String(value)};try{consolePageQuery(provider,path,page);return page;}catch{ /* unqualified continuation */ }}}
}
