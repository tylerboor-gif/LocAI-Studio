// ── memoryNames.ts (v6.0) — the one place a memory filename is derived ───────
/** Canonical conversational family identity, shared by every memory surface. */
export function coreMemoryFamily(by: string): string | undefined {
  const id = by.trim().toLowerCase();
  if (/image|video|wan|sora|veo|cogvideo|generate/.test(id)) return undefined;
  if (/^(grok|xai)(?:$|[-_0-9 .])/.test(id)) return 'Grok';
  if (/^(gpt|openai)(?:$|[-_0-9 .])/.test(id)) return 'GPT';
  if (/^(gemini)(?:$|[-_0-9 .])/.test(id)) return 'Gemini';
  if (/^(kimi|moonshot)(?:$|[-_0-9 .])/.test(id)) return 'Kimi';
  if (/^(claude|anthropic)(?:$|[-_0-9 .])/.test(id)) return 'Claude';
  if (/^deepseek(?:$|[-_0-9 .])/.test(id)) return 'DeepSeek';
  if (/^(glm|z[.]?ai)(?:$|[-_0-9 .])/.test(id)) return 'GLM';
  if (/^(qwen|alibaba)(?:$|[-_0-9 .])/.test(id)) return 'Qwen';
  return undefined;
}
/** The ONE notes file a writer keeps in a project or roundtable tier. Named in
 *  the tool description and enforced by memoryTool's create guard. */
export function canonicalLeafFor(by: string): string {
  return `Project_Notes_${(by || 'Shared').replace(/[^A-Za-z0-9_-]+/g, '_')}.md`;
}
