/**
 * Provider-native search on the OpenAI-compatible chat/completions path.
 * Isolated adapters so the generic sender does not invent OpenAI hosted tools
 * for Qwen or Z.ai.
 */
import { toolAllowedOnModel } from './toolCapabilities';
export function qwenEnableSearchBody(webSearch: boolean): Record<string, unknown> {
  return webSearch ? { enable_search: true } : {};
}

export function zaiWebSearchTool(): Record<string, unknown> {
  return {
    type: 'web_search',
    web_search: {
      enable: true,
      search_engine: 'search-prime',
      search_result: true,
    },
  };
}

export function applyCompatHostedSearch(
  provider: 'xai' | 'openai' | 'kimi' | 'deepseek' | 'zai' | 'alibaba',
  body: Record<string, unknown>,
  webSearch: boolean,
): Record<string, unknown> {
  if (!webSearch) return body;
  if (provider === 'alibaba') {
    const model = typeof body.model === 'string' ? body.model : '';
    return toolAllowedOnModel('alibaba', model, 'webSearch') ? { ...body, ...qwenEnableSearchBody(true) } : body;
  }
  if (provider === 'zai') {
    const tools = Array.isArray(body.tools) ? [...body.tools as unknown[]] : [];
    if (!tools.some(t => (t as { type?: string }).type === 'web_search')) tools.push(zaiWebSearchTool());
    return { ...body, tools };
  }
  return body;
}

/** Only observed provider metadata creates an execution event; enabling a tool does not. */
export function compatSearchEvidence(provider: string, frame: unknown, id: string): import('../types').ChatToolEvent | null {
 if(provider !== 'zai' && provider !== 'alibaba')return null;
 const f=frame as {web_search?:Array<{link?:string;url?:string}>;search_info?:{search_results?:Array<{url?:string}>};output?:{search_info?:{search_results?:Array<{url?:string}>}}};
 const rows=provider==='zai'?f.web_search:(f.search_info ?? f.output?.search_info)?.search_results;
 if(!Array.isArray(rows))return null;
 const links=rows.map(x=>'link' in x?x.link ?? x.url:x.url).filter((x):x is string=>typeof x==='string' && /^https?:\/\//.test(x));
 return {id,tool:'web_search',status:'executed',title:links.length?`Search executed · ${links.length} sources`:'Search executed · no citations returned',...(links.length?{links:[...new Set(links)]}:{})};
}
