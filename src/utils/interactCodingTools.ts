// ── interactCodingTools.ts (v6.6.5 §19/§20) — WHAT THE MODEL CAN ACTUALLY DO ─
//
// A Coding mode the model cannot reach is a panel, not a mode. `interactCoding`
// gave the OWNER a workspace; this gives the MODEL the tools to work in it, and
// nothing more than the owner granted.
//
// The rules are the substrate's, not new ones:
//   - read before write (the substrate enforces it; we do not re-implement it);
//   - writes refused unless the owner granted write authority on THIS
//     conversation — a sibling's permission is not this conversation's;
//   - only this conversation's contained copy is reachable, because the
//     workspace id is the conversation id;
//   - the original repository is never written by any of this.
//
// A refusal comes back as a sentence the model can act on, not an empty result:
// a tool that silently returns nothing teaches a model to try again harder.

import { conversationById } from './conversationStore';
import { readWorkspaceFile, editWorkspaceFile } from './interactCoding';
import { healTool } from './healClient';
import { searchText, type SearchHit } from './hubToolResult';

export interface CodingToolSchema extends Record<string, unknown> {
  type: 'function';
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

const obj = (properties: Record<string, unknown>, required: string[]) =>
  ({ type: 'object', properties, required, additionalProperties: false });

/**
 * The tools this conversation may offer right now. Empty unless it is in Coding
 * mode with a workspace attached — a Chat conversation must not carry workspace
 * chrome (§18), and a Coding conversation with nothing staged has nothing to
 * offer.
 */
export function codingToolSchemas(conversationId: string | null | undefined): CodingToolSchema[] {
  const c = conversationId ? conversationById(conversationId) : null;
  if (!c || c.mode !== 'coding' || !c.coding?.rootId) return [];
  const tools: CodingToolSchema[] = [
    {
      type: 'function',
      name: 'workspace_list',
      description: 'List files in this conversation\'s contained workspace copy.',
      parameters: obj({ path: { type: 'string', description: 'Directory, relative to the workspace root. Defaults to the root.' } }, []),
    },
    {
      type: 'function',
      name: 'workspace_read',
      description: 'Read a file from this conversation\'s contained workspace copy. Read a file before proposing a change to it.',
      parameters: obj({ path: { type: 'string', description: 'File path relative to the workspace root.' } }, ['path']),
    },
    {
      type: 'function',
      name: 'workspace_search',
      description: 'Search this conversation\'s contained workspace copy for a string.',
      parameters: obj({ query: { type: 'string', description: 'Text to find.' } }, ['query']),
    },
  ];
  if (c.coding.canWrite) {
    tools.push({
      type: 'function',
      name: 'workspace_edit',
      description:
        'Replace exact text in a file in this conversation\'s contained copy. The original repository is never written. '
        + 'You must have read the file in this conversation first.',
      parameters: obj({
        path: { type: 'string', description: 'File path relative to the workspace root.' },
        old_text: { type: 'string', description: 'Exact text to replace. Must occur once.' },
        new_text: { type: 'string', description: 'Replacement text.' },
      }, ['path', 'old_text', 'new_text']),
    });
  }
  return tools;
}

export const CODING_TOOL_NAMES = new Set(['workspace_list', 'workspace_read', 'workspace_search', 'workspace_edit']);

/**
 * Answer a coding tool call, or return null if the call is not ours so the
 * existing app-tool bridge handles it exactly as before.
 */
export function runCodingTool(
  conversationId: string | null | undefined,
  name: string,
  args: Record<string, unknown>,
): Promise<string> | null {
  if (!CODING_TOOL_NAMES.has(name)) return null;
  const c = conversationId ? conversationById(conversationId) : null;
  if (!c || c.mode !== 'coding' || !c.coding?.rootId) {
    return Promise.resolve(
      'Refused: this conversation has no contained workspace. Switch it to Coding mode and attach a repository first.',
    );
  }
  return (async () => {
    if (name === 'workspace_read') {
      const r = await readWorkspaceFile(c.id, String(args.path ?? ''));
      return r.ok ? (r.text ?? '') : `Refused: ${r.error ?? 'that file could not be read.'}`;
    }
    if (name === 'workspace_edit') {
      /* Checked here as well as in the substrate: the model should be told why,
         in its own tool result, rather than seeing an opaque failure. */
      if (!c.coding!.canWrite) {
        return 'Refused: this conversation is read-only. The owner has not granted write authority, so no change was made. Describe the change instead.';
      }
      const r = await editWorkspaceFile(c.id, {
        path: String(args.path ?? ''),
        old_text: String(args.old_text ?? ''),
        new_text: String(args.new_text ?? ''),
      });
      return r.ok ? `Edited ${String(args.path)} in the contained copy.` : `Refused: ${r.error ?? 'the edit did not apply.'}`;
    }
    const tool = name === 'workspace_list' ? 'workspace_list' : 'workspace_search';
    const r = await healTool(c.id, tool, args, { canWrite: false });
    if (r.ok === false) return `Refused: ${String(r.error ?? 'that call did not succeed.')}`;
    if (name === 'workspace_search' && Array.isArray(r.hits)) return searchText(r.hits as SearchHit[], String(args.query ?? ''), Number(r.total) || undefined);
    return typeof r.text === 'string' ? r.text : JSON.stringify(r);
  })();
}

/**
 * The conversation a ChatPage scope belongs to. Derived from the scope key
 * rather than threaded as a second prop, so there is one source for "which
 * conversation is this" instead of two that can disagree.
 */
export function conversationIdFromScope(scope: string): string | null {
  const at = scope.indexOf('::');
  return at === -1 ? null : scope.slice(at + 2) || null;
}
