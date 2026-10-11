import type { ChatToolEvent } from '../types';
type Item = { id?: string; type?: string; code?: string; outputs?: Array<{logs?:string;content?:string}>; action?: {sources?:Array<{url?:string}>}; results?:Array<{url?:string}>; content?:Array<{annotations?:Array<{url?:string}>}> };
/** One request-local collector. Capability flags are deliberately not inputs. */
export function hostedToolEvidence(requestId: string) {
 const items = new Map<string, Item>();
 const links = new Set<string>();
 const counts: Record<string,number> = {};
 let emitted = false;
 const add = (item: Item) => {
  for(const c of item.content ?? [])for(const a of c.annotations ?? [])if(a.url)links.add(a.url);
  if(!['web_search_call','x_search_call','file_search_call','code_interpreter_call'].includes(item.type ?? ''))return;
  const key=item.id ?? JSON.stringify(item);
  if(!items.has(key))counts[item.type!]=(counts[item.type!] ?? 0)+1;
  items.set(key,item);
 };
 return { add, counts, citation:(url:string)=>links.add(url),
  finish(usage:Record<string,unknown>, emit?: (e:ChatToolEvent)=>void) {
   if(emitted)return;emitted=true;
   const native=usage.server_side_tool_usage_details as Record<string,number>|undefined;
   for(const [wire,type] of [['web_search_calls','web_search_call'],['x_search_calls','x_search_call'],['file_search_calls','file_search_call'],['code_interpreter_calls','code_interpreter_call']]){
    if((native?.[wire] ?? 0)>0 && !counts[type]){items.set(`usage:${type}`,{id:`usage:${type}`,type});counts[type]=native![wire];}
   }
   const searchTypes=new Set([...items.values()].filter(i=>i.type==='web_search_call'||i.type==='x_search_call').map(i=>i.type));
   if(!searchTypes.size && links.size)items.set('citations',{id:'citations',type:'web_search_call'});
   for(const [key,i] of items){
    const tool:ChatToolEvent['tool']=i.type==='x_search_call'?'x_search':i.type==='file_search_call'?'file_search':i.type==='code_interpreter_call'?'code_interpreter':'web_search';
    const own=(i.action?.sources ?? i.results ?? []).map(x=>x.url).filter((x):x is string=>!!x);
    const citations=own.length ? own : (tool==='web_search'||tool==='x_search') && searchTypes.size<=1 ? [...links] : [];
    const code=i.code, output=i.outputs?.map(x=>x.logs ?? x.content ?? '').join('\n');
    emit?.({id:`${requestId}:${key}`,tool,status:'executed',title:tool==='file_search'?'File search executed':tool==='code_interpreter'?'Code executed':citations.length?`${tool==='x_search'?'X search':'Search'} executed · ${citations.length} sources`:'Search executed · no citations returned',...(citations.length?{links:[...new Set(citations)]}:{}),...(code?{code}:{}),...(output?{output}:{})});
   }
   if(searchTypes.size>1 && links.size)emit?.({id:`${requestId}:unassigned-sources`,tool:'function_call',title:'Provider sources · Web/X ownership not reported',links:[...links]});
  }
 };
}
