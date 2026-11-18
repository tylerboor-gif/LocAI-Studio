// Shared deterministic Bench fixtures (all permanent suites). $0 — no provider, no network.
import '../support/setup';
import type { SpeakerRunArgs } from '../../src/components/RoundtableWorkspace';
import type { HubEngineDeps, HubRole } from '../../src/utils/hub';

globalThis.fetch = async () => { throw new Error('Network forbidden in LocAI deterministic Bench suites'); };

export const connections = ['anthropic', 'kimi', 'gemini', 'gpt', 'xai', 'deepseek', 'zai', 'alibaba']
  .map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;

export const role = (id: string, provider: string, model: string, over: Partial<HubRole> = {}): HubRole => ({
  id, name: id, icon: id[0].toUpperCase(), kind: 'worker', provider: provider as never, model, canWrite: true, tools: {}, ceilingUsd: 0, brief: '', ...over,
});

export interface Deferred { resolve: (text?: string) => void; reject: (e: Error) => void; args: SpeakerRunArgs }
/** An engine whose provider calls stay open until the test settles them. */
export function heldEngine() {
  const pending = new Map<string, Deferred>();
  const calls: SpeakerRunArgs[] = [];
  const waiters: Array<() => void> = [];
  const deps = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: (a: SpeakerRunArgs) => new Promise<void>((res, rej) => {
      calls.push(a);
      const user = String(typeof a.messages?.[0]?.content === 'string' ? a.messages[0].content : JSON.stringify(a.messages?.[0]?.content));
      const title = /YOUR TASK: (.*)/.exec(user)?.[1]?.trim() ?? (/The crew finished/.test(user) ? '__review__' : '__other__');
      a.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      pending.set(title, {
        args: a,
        resolve: (text = 'done') => { a.onCost?.(0.01); a.onChunk?.(text); a.onFinishReason?.('stop'); pending.delete(title); res(); },
        reject: (e) => { pending.delete(title); rej(e); },
      });
      waiters.splice(0).forEach(w => w());
    }),
  } as unknown as HubEngineDeps;
  return {
    deps, calls, pending,
    /** Resolves once `n` provider calls are open at the same time. */
    async open(n: number, timeoutMs = 4000) {
      const start = Date.now();
      while (pending.size < n) {
        if (Date.now() - start > timeoutMs) throw new Error(`only ${pending.size}/${n} provider calls opened: ${[...pending.keys()].join(', ')}`);
        await new Promise<void>(r => { waiters.push(r); setTimeout(r, 20); });
      }
    },
  };
}
export const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
export async function until(pred: () => boolean, label: string, timeoutMs = 4000) {
  const start = Date.now();
  while (!pred()) { if (Date.now() - start > timeoutMs) throw new Error(`timed out waiting for ${label}`); await tick(10); }
}

/**
 * A scripted engine that answers immediately. `reviews` is consumed in order
 * for each closing-review turn; `tasks` answers worker turns by task title
 * (prefix match), optionally using the file tool.
 */
export type ToolCall = (name: string, args: Record<string, unknown>) => Promise<string>;
/** Supporting engine fixtures supply a review criterion; this is not native
 * semantic acceptance evidence (covered by blind-acceptance-hub separately). */
export function supportingPlan(plan:unknown):unknown {
 if(!plan||typeof plan!=='object'||Array.isArray(plan)||!Array.isArray((plan as {tasks?:unknown}).tasks))return plan;
 return {...plan,acceptanceCriteria:(plan as {acceptanceCriteria?:unknown}).acceptanceCriteria??[{id:'fixture-output',statement:'The requested fixture deliverable is present and usable.',evidenceKind:'content',verification:'Review the requested deliverable against the fixture brief.',required:true,mechanism:'reviewer'}]};
}
export function scriptedEngine(opts: { reviews?: string[]; tasks?: Record<string, (tool: ToolCall, user: string) => Promise<string> | string>; plan?: unknown }) {
  const reviews = [...(opts.reviews ?? [])];
  const calls: Array<{ kind: string; title?: string; args: SpeakerRunArgs }> = [];
  const deps = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: SpeakerRunArgs) => {
      const first = a.messages?.[0]?.content;
      const user = typeof first === 'string' ? first : Array.isArray(first) ? first.map((p: { text?: string }) => p.text ?? '').join('\n') : '';
      let reply = 'ok';
      if (/Produce a plan as JSON ONLY/.test(user)) { calls.push({ kind: 'plan', args: a }); reply = JSON.stringify(supportingPlan(opts.plan ?? { tasks: [] })); }
      else if (/CRITERION:/.test(user)&&/ARTIFACT:/.test(user)){calls.push({kind:'criterion-review',args:a});reply=JSON.stringify({status:'PASS',detail:'Supporting fixture reviewer response; not native acceptance evidence.'});}
      else if (/The crew finished/.test(user)) { calls.push({ kind: 'review', args: a }); reply = reviews.shift() ?? '{"outcome":"achieved","summary":"ok","defects":[],"checks":[]}'; }
      else {
        const title = /YOUR TASK: (.*)/.exec(user)?.[1]?.trim() ?? '?';
        calls.push({ kind: 'task', title, args: a });
        const key = Object.keys(opts.tasks ?? {}).find(k => title.startsWith(k));
        if (key) reply = await opts.tasks![key]((n, args) => a.onFileTool!(n, args), user);
      }
      a.onCost?.(0.001); a.onChunk?.(reply); a.onFinishReason?.('stop');
    },
  } as unknown as HubEngineDeps;
  return { deps, calls };
}

/** v6.8.7.5 Gate 2 — the Job tab is the Hub's default. A test about the Board selects the Board tab, as the owner would.
 *  `ifPresent` is for shared mount helpers that also mount screens with no tab bar (no job, or a draft in the composer). */
export async function openBoardTab(renderer: { root: { findAll: (pred: (n: { type: unknown; props: Record<string, unknown> }) => boolean) => Array<{ props: Record<string, unknown> }> } }, opts: { ifPresent?: boolean } = {}): Promise<void> {
  const { act } = await import('react');
  const tab = renderer.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && String(n.props.title ?? '').startsWith('The work:'))[0];
  if (!tab) { if (opts.ifPresent) return; throw new Error('openBoardTab: the Hub has no Board tab on screen'); }
  await act(async () => { (tab.props.onClick as () => void)(); });
}

/** v6.8.7.5 Gate 3 — every job action other than the one primary lives in the "More" sheet; open it. Test renderer. */
export async function openMore(renderer: { root: { findAll: (pred: (n: { type: unknown; props: Record<string, unknown> }) => boolean) => Array<{ props: Record<string, unknown> }> } }): Promise<void> {
  const { act } = await import('react');
  const button = renderer.root.findAll(n => n.type === 'button' && n.props['data-open-more'] !== undefined)[0];
  if (!button) throw new Error('openMore: the job header has no More button');
  await act(async () => { (button.props.onClick as () => void)(); });
}

/** v6.8.7.5 Gate 4 — Team is a sheet, not a tab: More › Team opens the same editor in place. */
export async function openTeam(renderer: Parameters<typeof openMore>[0]): Promise<void> {
  const { act } = await import('react');
  await openMore(renderer);
  const item = renderer.root.findAll(n => n.type === 'button' && n.props['data-more-action'] === 'team')[0];
  if (!item) throw new Error('openTeam: More has no Team item (the job has no crew)');
  await act(async () => { (item.props.onClick as () => void)(); });
}

/** The same for a react-dom mount. The sheet portals into the document, so query `document` afterwards. */
export async function openMoreDom(scope: ParentNode = document): Promise<void> {
  const { act } = await import('react');
  const button = scope.querySelector('[data-open-more]') as HTMLButtonElement | null;
  if (!button) throw new Error('openMoreDom: the job header has no More button');
  await act(async () => { button.click(); });
}
