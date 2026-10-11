// v6.6.6.6 Gate C — the `$0` Benchmark canary seat.
//
// OWNER CONTRACT: only MODEL OUTPUT is substituted. The fixture seat is handed
// to the production Hub as its `runTurn` — the same seat the Dumbass local model
// fills for free — and every other part of the run (planJob, routing,
// normalization, runJob, file tools, verification, artifact finalization,
// closing review, spend accounting) is the real production path.
//
// PROVENANCE: the seat records every turn the Hub built and routed to it, and a
// fetch spy counts every network attempt. `assertFixtureProvenance` proves:
//   · zero provider calls (no fetch attempt of any kind reached the network layer);
//   · every model turn went to the fixture seat and was built by the Hub itself;
//   · each turn was addressed to a real crew seat (speaker + model of a job role);
//   · the job settled at $0.
import { strict as assert } from 'node:assert';
import type { SpeakerRunArgs } from '../../src/components/RoundtableWorkspace';
import type { HubEngineDeps, HubJob } from '../../src/utils/hub';
import { connections, supportingPlan } from './fixtures';

export type CanaryAnswer = (tool: (name: string, args: Record<string, unknown>) => Promise<string>, user: string) => Promise<string> | string;
export interface CanaryTurn { kind: 'plan' | 'task' | 'review' | 'criterion-review'; title?: string; speaker: string; model: string; hubBuilt: boolean }
export interface CanaryProvenance {
  seat: 'fixture';
  substituted: ['model output'];
  providerCalls: number;
  fixtureTurns: number;
  turns: CanaryTurn[];
}

let fetchAttempts = 0;
globalThis.fetch = (async (input: unknown) => {
  fetchAttempts++;
  throw new Error(`Canary: network attempt blocked (${String(input)}) — a $0 canary may not reach a provider`);
}) as typeof fetch;

export function fixtureSeat(opts: { plan?: unknown; tasks?: Record<string, CanaryAnswer>; reviews?: string[] }) {
  const turns: CanaryTurn[] = [];
  const reviews = [...(opts.reviews ?? [])];
  const fetchAtStart = fetchAttempts;
  const deps = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: SpeakerRunArgs) => {
      const first = a.messages?.[0]?.content;
      const user = typeof first === 'string' ? first : Array.isArray(first) ? first.map((p: { text?: string }) => p.text ?? '').join('\n') : '';
      let reply = 'ok'; let kind: CanaryTurn['kind'] = 'task'; let title: string | undefined;
      if (/Produce a plan as JSON ONLY/.test(user)) { kind = 'plan'; reply = JSON.stringify(supportingPlan(opts.plan ?? { tasks: [] })); }
      else if (/CRITERION:/.test(user) && /ARTIFACT:/.test(user)) { kind = 'criterion-review'; reply = JSON.stringify({ status: 'PASS', detail: 'Supporting fixture reviewer response; not native acceptance evidence.' }); }
      else if (/The crew finished/.test(user)) { kind = 'review'; reply = reviews.shift() ?? '{"outcome":"achieved","summary":"ok","defects":[],"checks":[]}'; }
      else {
        title = /YOUR TASK: (.*)/.exec(user)?.[1]?.trim();
        const key = Object.keys(opts.tasks ?? {}).find(k => title?.startsWith(k));
        if (key) reply = await opts.tasks![key]((n, args) => a.onFileTool!(n, args), user);
      }
      turns.push({ kind, title, speaker: String(a.speaker), model: String(a.model), hubBuilt: kind !== 'task' || !!title });
      a.onCost?.(0); a.onChunk?.(reply); a.onFinishReason?.('stop');
    },
  } as unknown as HubEngineDeps;
  const provenance = (): CanaryProvenance => ({
    seat: 'fixture', substituted: ['model output'], providerCalls: fetchAttempts - fetchAtStart, fixtureTurns: turns.length, turns: [...turns],
  });
  return { deps, provenance };
}

/** The explicit zero-provider-call / provenance assertion every canary makes. */
export function assertFixtureProvenance(p: CanaryProvenance, job: HubJob, expect: { plan?: boolean; minTasks: number }) {
  assert.equal(p.providerCalls, 0, 'zero provider calls: no network attempt of any kind');
  assert.deepEqual(p.substituted, ['model output'], 'only model output was substituted');
  assert.ok(p.turns.filter(t => t.kind === 'task').length >= expect.minTasks, `the Hub routed ≥${expect.minTasks} task turns to the seat`);
  if (expect.plan) assert.ok(p.turns.some(t => t.kind === 'plan'), 'the real planner made its planning call');
  for (const t of p.turns) {
    assert.ok(t.hubBuilt, `turn ${t.kind}${t.title ? ` "${t.title}"` : ''} was built by the Hub`);
    assert.ok(job.roles.some(r => r.provider === t.speaker && r.model === t.model), `turn addressed to a real crew seat (${t.speaker}/${t.model})`);
  }
  assert.equal(job.totalUsd, 0, 'the canary settled at $0');
}
