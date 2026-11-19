// planCheckEntry.ts (v6.8.7.5 Gate 7 corrective 3): the body of scripts/hub/plan-check.mjs.
// It builds the job the way "Fix with the Hub" does, reads the map and the lines with the launcher's own function, and
// prices the request with the app's own functions (planRequestFor, repoPlanFigure). No network; nothing is sent.
import '../../tests/support/setup';
import { planMap } from '../heal/codeMap.mjs';
import { BUILT_IN_ROLE_PRESETS, newJobForProject, planRequestFor, repoPlanFigure, roleFromPreset, type HubJob } from '../../src/utils/hub';
import { briefGoal, makeBrief } from '../../src/utils/hubBrief';
import { ticketBrief } from '../../src/utils/hubBuild';
import { candidatePaths, planningLimit, storedPlanMap, type PlanMap } from '../../src/utils/hubPlanBudget';

interface Input { copy: string; title: string; body: string; provider: string; model: string; builder?: { provider: string; model: string }; ceilingUsd: number; print?: boolean }
const input = JSON.parse(process.env.LOCAI_PLAN_CHECK ?? '{}') as Input;

const t = ticketBrief({ title: input.title, description: input.body, acceptance: [], reproduction: [] } as never);
const brief = makeBrief(t.ask, t.acceptance);
const job = newJobForProject(t.name, null, briefGoal(brief), { jobCeilingUsd: input.ceilingUsd } as never) as HubJob;
job.brief = brief;
const preset = (id: string) => BUILT_IN_ROLE_PRESETS.find(p => p.id === id)!;
const lead = { ...roleFromPreset(preset('lead'), input.model), provider: input.provider as never, model: input.model };
const b = input.builder ?? { provider: input.provider, model: input.model };
job.roles = [lead, { ...roleFromPreset(preset('implementer'), b.model), provider: b.provider as never, model: b.model }];

const issue = `${job.goal}\n${brief.ask ?? ''}\n${(brief.acceptance ?? []).join('\n')}`;
const map = planMap(input.copy, { candidates: candidatePaths(issue), text: issue }) as unknown as PlanMap;
job.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'plan-check' }, staged: { at: 1, baseFingerprint: 'plan-check', files: map.files, label: 'plan-check' } } as never;
job.planMap = storedPlanMap(map, 2);

const req = planRequestFor(job, lead);
const fig = repoPlanFigure(job, lead);
const limit = planningLimit(fig.high, input.ceilingUsd);
const out = {
  lead: `${input.provider} ${input.model}`,
  priceKnown: Number.isFinite(fig.high),
  request: { characters: fig.requestChars, inputTokens: fig.inputTokens, outputCapTokens: fig.outputCap, toolSchemas: 0 },
  parts: { issueCharacters: job.goal.length, mapAndLinesCharacters: job.planMap.text.length, mapEntries: map.entries.length, codeFiles: map.files },
  lines: { excerpts: (map.context?.excerpts ?? []).map(e => `${e.path}:${e.from}-${e.to} (${e.why})`), characters: map.context?.chars ?? 0, capCharacters: map.context?.limits.capChars ?? 0, capReached: !!map.context?.cut, notFound: map.context?.missing ?? [] },
  estimateUsd: { low: fig.low, shownOnButton: fig.high, verifierCallIncluded: fig.verifierUsd },
  planningLimitUsd: limit, jobCeilingUsd: input.ceilingUsd,
  wouldSend: !(limit > 0 && fig.high > limit + 1e-9),
  assumed: 'The built-in Lead and Implementer presets. A Squad with other briefs, or a third member, changes the request by the length of those briefs.',
};
const usd = (n: number) => (Number.isFinite(n) ? `$${n.toFixed(4)}` : 'Unknown (no published price for this model)');
if (process.env.LOCAI_PLAN_CHECK_JSON === '1') console.log(JSON.stringify(out, null, 2));
else {
  console.log([
    `Planning request for ${out.lead}: ONE call, no tool schemas. Nothing was sent.`,
    `Size: ${out.request.characters.toLocaleString('en-US')} characters, about ${out.request.inputTokens.toLocaleString('en-US')} input tokens. Output cap: ${out.request.outputCapTokens.toLocaleString('en-US')} tokens.`,
    `  the issue ${out.parts.issueCharacters.toLocaleString('en-US')} characters; the code map and lines ${out.parts.mapAndLinesCharacters.toLocaleString('en-US')} characters (${out.parts.mapEntries} map entries of ${out.parts.codeFiles} code files).`,
    `Lines from the copy: ${out.lines.excerpts.length} places, ${out.lines.characters.toLocaleString('en-US')} of ${out.lines.capCharacters.toLocaleString('en-US')} characters${out.lines.capReached ? ' (the cap was reached)' : ''}.`,
    ...out.lines.excerpts.map(e => `  ${e}`),
    ...(out.lines.notFound.length ? [`  quoted in the issue but not found: ${out.lines.notFound.map(s => JSON.stringify(s)).join(', ')}`] : []),
    `Estimate shown on the button: ${usd(out.estimateUsd.shownOnButton)} (the planning call at its output cap, plus ${usd(out.estimateUsd.verifierCallIncluded)} for the verifier call). A short plan: about ${usd(out.estimateUsd.low)}.`,
    `Planning limit at a ${usd(out.jobCeilingUsd)} job ceiling: ${usd(out.planningLimitUsd)}. ${!out.priceKnown ? 'With no published price, the job\'s Unknown-spend setting decides whether it is sent.' : out.wouldSend ? 'The call would be sent.' : 'The call would NOT be sent.'}`,
    `Assumed: ${out.assumed}`,
  ].join('\n'));
}
if (input.print) console.log(`\n── SYSTEM ──\n${req.system}\n\n── REQUEST ──\n${req.planPrompt}`);
process.exit(0);
