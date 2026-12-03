import {PACKET_FIELDS,type PacketField} from './modelDiscovery';
import type {ResearchTarget} from './researchTarget';
export interface ResearchFinding {field:PacketField;value?:string;claim?:string;sources:string[];issues:string[];evidence:string[]}
const aliases:Record<string,PacketField>={
 'input modalities':'modalities.input','output modalities':'modalities.output','context window':'limits.context','context limit':'limits.context','max output':'limits.maxOutput','maximum output tokens':'limits.maxOutput',
 'reasoning effort levels':'reasoning.effortLevels','default reasoning effort':'reasoning.defaultEffort','thinking':'thinking','temperature':'temperature','function calling':'tools.functionCalling','structured output':'tools.structuredOutput','hosted tools':'tools.hosted','transport restrictions':'transport.restrictions',
 'input price':'pricing.input','input pricing':'pricing.input','output price':'pricing.output','output pricing':'pricing.output','cached input price':'pricing.cachedInput','tool pricing':'pricing.tools','aliases':'lifecycle.aliases','deprecation':'lifecycle.deprecation',
};
const clean=(s:string)=>s.replace(/^[\s*`]+|[\s*`]+$/g,'').trim();
const fieldFor=(label:string):PacketField|undefined=>{const key=clean(label).toLowerCase();return PACKET_FIELDS.find(f=>f.toLowerCase()===key)??aliases[key];};
const urls=(s:string)=>[...new Set(s.match(/https?:\/\/[^\s<>"')\]|]+/g)??[])].filter(s=>{try{return ['https:','http:'].includes(new URL(s).protocol);}catch{return false;}}).slice(0,12);
const unknown=(s:string)=>/^(unknown|unresolved|not (?:documented|specified|found)|tbd|n\/a|[-—?])\.?$/i.test(clean(s));
const escaped=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
/** Bounded review projection only. Model confidence/Verified/PASS strings never become qualification authority. */
export function researchFindings(target:ResearchTarget,text:string):ResearchFinding[]{
 const rows=new Map<PacketField,Array<{value:string;claim:string;sources:string[];evidence:string}>>();
 const issues:string[]=[],truncated=new Set<PacketField>();
 const textBounded=text.slice(0,160000),identified=target.packet.model.length<=512&&new RegExp(`(?<![a-zA-Z0-9._/-])${escaped(target.packet.model)}(?![a-zA-Z0-9._/-])`).test(textBounded);
 const add=(field:PacketField|undefined,value:unknown,claim:string,evidence:string,sourceText:string)=>{
  if(!field||value==null)return;
  const v=typeof value==='string'?clean(value):JSON.stringify(value);if(!v||v.length>2000)return;
  const list=rows.get(field)??[];if(list.length>=12){truncated.add(field);return;}list.push({value:v,claim:(claim||v.match(/\b(?:Verified|PASS|high confidence|medium confidence|low confidence)\b/i)?.[0]||'').slice(0,240),sources:urls(sourceText),evidence:evidence.slice(0,3000)});rows.set(field,list);
 };
 if(!identified)issues.push('Exact target ID is not explicitly identified in the reply; inspect the original evidence.');
 if(text.length>textBounded.length)issues.push('Review extraction limited to the first 160,000 characters; the full reply is retained.');
 if(identified){
  const lines=textBounded.split(/\r?\n/).slice(0,4000);
  const cells=(line:string)=>line.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(clean);
  for(let i=0;i<lines.length-2;i++){
   if(!lines[i].includes('|')||!/^\s*\|?\s*:?-{3}/.test(lines[i+1]))continue;
   const header=cells(lines[i]).map(s=>s.toLowerCase().replace(/\s+/g,' ').replace(/\s*\/\s*/g,'/'));
   const f=header.findIndex(s=>/^(field|field name|canonical field|capability|parameter|property|specification)$/.test(s)),v=header.findIndex(s=>/^(value|resolved value(?:\/documentation finding)?|proposed value|candidate(?: value)?|finding|result|support)$/.test(s));
   const model=header.findIndex(s=>/^(model|model id|target)$/.test(s)),claim=header.findIndex(s=>/confidence|verification|status|claim/.test(s)),source=header.findIndex(s=>/source|citation|evidence|url/.test(s));
   if(f<0||v<0)continue;
   for(let j=i+2;j<lines.length&&lines[j].includes('|')&&lines[j].trim();j++){
    const c=cells(lines[j]);if(c.length!==header.length)continue;if(model>=0&&clean(c[model]??'')!==target.packet.model)continue;
    // A field table explicitly scoped to another model is never borrowed for this target.
    const context=lines.slice(0,i).filter(l=>/^#{1,6}\s/.test(l)).at(-1)??'';
    const declared=lines.slice(0,i).join('\n').match(/(?:target|model(?: id)?)\s*[:=]\s*`?([a-zA-Z0-9._/-]+)/gi)?.at(-1)?.replace(/^.*?[:=]\s*`?/,'');
    const headingId=context.match(/\b[a-zA-Z]+[-_][a-zA-Z0-9_.-]*\d[a-zA-Z0-9_.-]*/)?.[0];
    if(model<0&&((declared&&declared!==target.packet.model)||(headingId&&headingId!==target.packet.model)))continue;
    add(fieldFor(c[f]??''),c[v],claim>=0?c[claim]??'':'',lines[j],source>=0?c[source]??'':c[v]??'');
   }
  }
  for(const match of textBounded.matchAll(/```(?:json)\s*\n([\s\S]*?)```/g)){
   const prefix=textBounded.slice(Math.max(0,(match.index??0)-180),match.index);
   if(!/qualification|integration|research|candidate/i.test(prefix))continue;
   try{
    const block=JSON.parse(match[1]) as Record<string,unknown>;
    if(!block||typeof block!=='object'||Array.isArray(block))continue;
    const model=block.model??block.modelId??block.model_id;
    if(model!==target.packet.model||(block.provider!==undefined&&block.provider!==target.packet.provider))continue;
    const facts=block.facts??block.candidateFacts??block.candidate_fields;if(!facts||typeof facts!=='object'||Array.isArray(facts))continue;
    for(const [label,raw]of Object.entries(facts)){
     if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
      const fact=raw as Record<string,unknown>;add(fieldFor(label),fact.value,[fact.confidence,fact.verification,fact.status].filter(x=>typeof x==='string').join(' · '),JSON.stringify(raw),JSON.stringify(fact.sources??fact.source??''));
     }else add(fieldFor(label),raw,'',JSON.stringify(raw),'');
    }
   }catch{issues.push('A labeled JSON block was malformed; it was not interpreted.');}
  }
 }
 return PACKET_FIELDS.map(field=>{
  const proposed=rows.get(field)??[],usable=proposed.filter(p=>!unknown(p.value));
  const distinct=[...new Set(usable.map(p=>p.value.toLowerCase().replace(/\s+/g,' ')))];
  const notes=[...issues];const conflict=distinct.length>1||(usable.length>0&&usable.length<proposed.length)||truncated.has(field);if(conflict)notes.push('Conflicting proposed values; unresolved.');
  if(!usable.length)notes.push('No unambiguous proposed value.');
  const sources=[...new Set(proposed.flatMap(p=>p.sources))];if(usable.length&&!sources.length)notes.push('No associated source URL reported.');
  const value=!conflict&&distinct.length===1?usable[0].value:undefined,canonical=target.packet.facts[field];
  if(value&&canonical.status==='known'&&String(canonical.value).toLowerCase()!==value.toLowerCase())notes.push('Differs from the canonical value; investigate before any change.');
  return {field,value,claim:[...new Set(proposed.map(p=>p.claim).filter(Boolean))].join(' · ')||undefined,sources,issues:notes,evidence:proposed.map(p=>p.evidence)};
 });
}

/* ── v6.8.8 Gate A (TIA prepares the packet, tai/analyst/packet.ts) — the same field names and "unknown" words, shared ── */
/** A field label as a page or a reply writes it ("Context window", "input price") → the packet field, or undefined. */
export const packetFieldFor=(label:string):PacketField|undefined=>fieldFor(label);
/** v6.8.8.5 session 3 (Gate C1): a fact's name as pages write it ("structured output"), the first label naming it. */
export const packetFieldWords=(field:PacketField):string=>Object.entries(aliases).find(([,f])=>f===field)?.[0]??field.replace(/[.]/g,' ');
/** "Unknown", "not documented", "N/A", "—": a value that says nothing was found. */
export const isUnknownValue=(s:string):boolean=>!clean(String(s??''))||unknown(String(s??''));
/** What each field asks, in plain words, for one small typed question per field. */
export const PACKET_FIELD_QUESTION:Readonly<Record<PacketField,string>>=Object.freeze({
 'modalities.input':'what kinds of input it accepts (text, images, audio, video, files)',
 'modalities.output':'what kinds of output it produces (text, images, audio)',
 'limits.context':'its context window: the most tokens it accepts in one request',
 'limits.maxOutput':'the most output tokens it can write in one reply',
 'reasoning.effortLevels':'the reasoning or thinking effort levels it offers',
 'reasoning.defaultEffort':'its default reasoning effort level',
 'thinking':'whether it has a thinking or reasoning mode, and how it is turned on',
 'temperature':'whether the temperature setting is supported, and its range',
 'tools.functionCalling':'whether it supports function calling (tool calls)',
 'tools.structuredOutput':'whether it supports structured output (JSON schema)',
 'tools.hosted':'which built-in tools the provider runs for it (web search, code interpreter, file search)',
 'transport.restrictions':'any restriction on how it is called (only one API, no streaming, batch only)',
 'pricing.input':'its price for input tokens, in dollars per million tokens',
 'pricing.output':'its price for output tokens, in dollars per million tokens',
 'pricing.cachedInput':'its price for cached input tokens, in dollars per million tokens',
 'pricing.tools':'what its built-in tools cost, per call or per thousand calls',
 'lifecycle.aliases':'its other names or aliases (a dated snapshot id, a "latest" alias)',
 'lifecycle.deprecation':'its deprecation or shutdown date, if one is announced',
});
