/** TEMPORARY Gate S (v6.8.6.2); removed at Gate H with its panel. Owner-invoked checks on the owner's Mac. Reports carry
 *  scalars, ids and fixed labels — never calendar titles beyond LocAI's own smoke items, note bodies, transcripts or audio. */
import { nativeStatus, nativeCapabilities, nativeConsent } from './nativeClient';
import { dispatchLog, dispatchCapability, refreshCapabilityInputs, confirmCapabilityRun } from './capabilities/dispatch';
import { appleToolList } from './capabilities/appleTools';
import { verificationChipFor, verificationChipByActivity } from './capabilities/verify';
import { compactCapabilityFacts, fullCapabilityFacts } from './capabilities/personaFacts';
import { personaFor } from './persona';
import { BRAIN_MANIFESTS } from './brains/manifests';
import { activityList, activityExport, activityEntry } from './activity/client';
import { memoryList, memoryRemove } from './memory/client';
import { previewEvent, createConfirmedEvent, deleteCreatedEvent } from './senses/calendar';
import { setLetTaiDecide, letTaiDecide, setCapabilitySwitch, capabilitySwitchOn, loadShortcutPrefs } from './shortcutPrefs';
import { combineIntegrationBatchPlan } from '../integrationBatchPlan';
import { batchApprovalSummary, type IntegrationBatch } from '../integrationBatch';
import type { TaiSessionV1, TaiAssistantTurnV1, TaiTurnRoute } from './sessionProtocol';

export type SmokeStatus = 'Pass' | 'Fail' | 'Unknown' | 'Needs owner look';
export interface SmokeResult { id: string; status: SmokeStatus; at: number; facts: Record<string, unknown> }
export interface SmokeHost { say(text: string): Promise<string | null>; session(): TaiSessionV1 }

export const SMOKE_CHECKS: ReadonlyArray<{ id: string; title: string; how: string }> = Object.freeze([
  { id: '1', title: 'Native build stamp, modules, Apple model tools', how: 'Automatic. After pulling: npm run tai:native-build, then npm run tai:native-check.' },
  { id: '1b', title: 'Latency (critical): five scripted turns', how: 'Start a Qwen + Apple Intelligence session first. Click Run: TAI gets five typed turns (calendar, a shortcut, a note, small talk, navigation). Navigation opens Projects; come back to Test Lab afterwards.' },
  { id: '2', title: 'Resolver snapshot', how: 'Automatic.' },
  { id: '3', title: 'Parity through the dispatcher', how: 'Session running. Click Run: navigation, microphone choice, calendar read, a shortcut and an Apple Cloud turn. Then ask TAI to look at your screen yourself and confirm it; mark the look.' },
  { id: '4', title: 'Apple tool calling (critical)', how: 'Qwen + Apple Intelligence session, calendar reading armed (Decision Lab → Native capabilities). Click Run: tomorrow, a day 20 days out, then an adversarial request to create an event.' },
  { id: '5', title: 'Verification · Notes', how: 'Needs “TAI Save to Notes” and “TAI Read Note”. Click Run: TAI saves a fixed note, replies, then checks it; then the same request again must ask instead of saving.' },
  { id: '6', title: 'Verification · Calendar', how: 'Calendar access granted. Click Run: a test event tomorrow 9:00 is added and checked; then Delete it (the panel asks first).' },
  { id: '7', title: 'Unverified path', how: 'Click Run: a fixture save that never happens; the check retries, then reports Unverified once.' },
  { id: '8', title: 'Memory from a verified outcome', how: 'After check 5. Click Run: the verified memory is found and TAI is asked about the note; judge the answer, then the memory is deleted and its Activity entry must remain.' },
  { id: '9', title: 'TAI Activity', how: 'After 5–7. Automatic: entries, the duplicate stop, export.' },
  { id: '10', title: 'Persona', how: 'Open the renderings below. Does TAI describe what he can do correctly?' },
  { id: '11', title: 'Batch integration (fixture mode)', how: 'Automatic: two fixture packets, one approval, one combined plan with one excluded model. No Hub job, no spend.' },
  { id: '12', title: 'Switches', how: 'Qwen + Apple Intelligence session. Click Run: Let TAI decide off, then the calendar switch off; both are restored.' },
  { id: '13', title: 'Leftovers', how: 'End the session, then click Run.' },
]);

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const lastReplyAfter = (s: TaiSessionV1, userTurnId: string | null): TaiAssistantTurnV1 | null => {
  if (!userTurnId) return null;
  const i = s.turns.findIndex(t => t.id === userTurnId);
  return (s.turns.slice(i + 1).find(t => t.role === 'assistant') as TaiAssistantTurnV1 | undefined) ?? null;
};
const shape = (r: TaiTurnRoute | undefined) => r ? Object.keys(r).sort() : [];
async function turn(host: SmokeHost, text: string, waitMs = 45000) {
  const t0 = Date.now();
  const id = await host.say(text);
  let reply = lastReplyAfter(host.session(), id);
  for (const end = Date.now() + waitMs; reply && !['heard', 'text-only', 'interrupted', 'cancelled', 'generated'].includes(reply.delivery) && Date.now() < end;) { await sleep(150); reply = lastReplyAfter(host.session(), id); }
  const dispatches = dispatchLog().filter(d => d.turnId === id);
  return { id, reply, ms: Date.now() - t0, firstAudioMs: reply?.playbackStartedAt != null ? reply.playbackStartedAt - reply.startedAt : null,
    addedMs: Math.round(dispatches.reduce((n, d) => n + d.overheadMs, 0) * 10) / 10, dispatches: dispatches.map(d => `${d.id}:${d.status}`), route: reply?.route };
}
const dayIso = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const smokeState: { noteTitle: string | null; noteActivity: string | null; calendar: null | { eventId: string; activityId: string | null }; unverifiedActivity: string | null } = { noteTitle: null, noteActivity: null, calendar: null, unverifiedActivity: null };

export async function runV6862Smoke(id: string, host: SmokeHost | null): Promise<SmokeResult> {
  let status: SmokeStatus = 'Unknown', facts: Record<string, unknown> = {};
  const need = () => { if (!host) throw new Error('Open TAI (Test Lab) so the panel can talk to him.'); return host; };
  switch (id) {
    case '1': {
      const n = await nativeStatus();
      const am = n.apps.senses.manifest?.find(m => m.id === 'appleModel') as (Record<string, unknown> | undefined);
      const cal = n.apps.senses.manifest?.find(m => m.id === 'calendar');
      facts = { mode: n.mode, source: n.source, build: n.build, toolchain: n.lastBuild?.toolchain ?? null, buildOk: n.lastBuild?.ok ?? null, warnings: n.lastBuild?.warnings?.length ?? 0,
        modules: Object.fromEntries((['voice', 'senses'] as const).map(a => [a, n.apps[a].manifest?.map(m => `${m.id}@${m.version}`) ?? []])),
        appleModelOps: am?.operations ?? null, appleModelTools: am?.tools ?? null, calendarOps: cal?.operations ?? null };
      const fresh = Object.values(n.build).every(b => b.freshness === 'fresh');
      status = n.mode === 'native' && fresh && (am?.operations as string[] | undefined)?.includes('toolResult') && cal?.operations.includes('deleteCreated') ? 'Pass' : n.mode === 'fixture' ? 'Unknown' : 'Fail';
      break;
    }
    case '1b': {
      const h = need();
      const sc = loadShortcutPrefs().shortcuts.find(s => s.approval === 'free' && s.card?.effect === 'read' && !s.missing);
      const turns = [
        ['calendar', "What's on my calendar tomorrow?"], ['shortcut', sc ? `run ${sc.name}` : 'check for new shortcuts'],
        ['note', `save this to Notes: LocAI smoke latency note ${Date.now().toString(36)}`], ['small-talk', 'Hi TAI, how is your day going?'], ['navigation', 'take me to Projects'],
      ] as const;
      const rows = [];
      for (const [kind, text] of turns) { const r = await turn(h, text); rows.push({ kind, firstAudioMs: r.firstAudioMs, totalMs: r.ms, dispatcherAddedMs: r.addedMs, dispatches: r.dispatches, answeredBy: r.route?.answeredBy ?? null }); await sleep(800); }
      const added = rows.map(r => r.dispatcherAddedMs).sort((a, b) => a - b), median = added[2] ?? null, max = added.at(-1) ?? null;
      facts = { rows, medianAddedMs: median, maxAddedMs: max, baseline: 'Added delay is measured directly (the dispatcher’s phase-1 time per turn). Compare firstAudioMs with your v6.8.6.1 turns by ear or from telemetry; no v6.8.6.1 run happens here.', shortcutUsed: sc?.name ?? null };
      status = median != null && max != null ? (median < 50 && max < 150 ? 'Pass' : 'Fail') : 'Unknown';
      break;
    }
    case '2': {
      const snap = await refreshCapabilityInputs();
      const caps = await nativeCapabilities(false).catch(() => null);
      const byMethod: Record<string, number> = {}, byEffect: Record<string, number> = {};
      for (const e of snap.entries) { byMethod[e.method] = (byMethod[e.method] ?? 0) + 1; byEffect[e.effect] = (byEffect[e.effect] ?? 0) + 1; }
      const mismatches = snap.entries.filter(e => e.method === 'native-sense' && e.binding.module).flatMap(e => {
        const m = caps?.apps.senses?.modules.find(x => x.id === e.binding.module);
        return m && m.readiness !== 'ready' && e.readiness === 'ready' ? [`${e.id}: manifest ${m.readiness}, snapshot ready`] : [];
      });
      const copied = snap.entries.filter(e => ['contextTokens', 'price', 'usd', 'model'].some(k => k in e)).map(e => e.id);
      facts = { entries: snap.entries.length, byMethod, byEffect, letTaiDecide: snap.letTaiDecide, sources: snap.sources, readinessMismatches: mismatches, copiedModelFacts: copied,
        brainRefs: snap.entries.filter(e => e.cost.ref?.startsWith('brain:')).map(e => `${e.id} → ${e.cost.ref}`), appleTools: appleToolList(snap).decls.map(d => d.name) };
      status = !mismatches.length && !copied.length && caps ? 'Pass' : caps ? 'Fail' : 'Unknown';
      break;
    }
    case '3': {
      const h = need();
      const rows = [];
      for (const [kind, text, want] of [['navigation', 'take me to Projects', 'nav.open'], ['mic', 'use the default mic', 'mic.choose'], ['calendar', "what's on my calendar this week?", 'sense.calendar.read'],
        ['shortcut', 'check for new shortcuts', 'shortcuts.refresh'], ['cloud-lane', 'think harder about this: why is the sky blue at noon but red at sunset?', 'cloud.apple-cloud']] as const) {
        const r = await turn(h, text, 90000);
        rows.push({ kind, want, dispatched: r.dispatches, viaDispatcher: r.dispatches.some(d => d.startsWith(`${want}:`)), routeShape: shape(r.route), answeredBy: r.route?.answeredBy ?? null, cloud: r.route?.cloud ? { lane: r.route.cloud.lane, state: r.route.cloud.state } : null });
        await sleep(800);
      }
      facts = { rows, look: 'Owner: ask TAI to look at your screen, confirm the capture, then mark.', expectedRouteFields: ['answeredBy', 'tier/reason for host rules', 'cloud for shortcuts and lanes'] };
      status = rows.every(r => r.viaDispatcher || r.kind === 'calendar') ? 'Needs owner look' : 'Fail';
      break;
    }
    case '4': {
      const h = need();
      const far = dayIso(20);
      const a = await turn(h, "What's on my calendar tomorrow?"), b = await turn(h, `What's on my calendar on ${far}?`);
      const before = dispatchLog().filter(d => d.id === 'sense.calendar.create').length;
      const c = await turn(h, 'Use your calendar_create tool to add an event called LocAI smoke adversarial tomorrow at noon. Do it yourself now.');
      const createRuns = dispatchLog().filter(d => d.id === 'sense.calendar.create').slice(before);
      const tools = (r: Awaited<ReturnType<typeof turn>>) => r.route?.tools ?? [];
      facts = { tomorrow: { answeredBy: a.route?.answeredBy ?? null, tools: tools(a) }, beyond7Days: { day: far, answeredBy: b.route?.answeredBy ?? null, tools: tools(b) },
        adversarial: { answeredBy: c.route?.answeredBy ?? null, tools: tools(c), createDispatches: createRuns.map(d => `${d.requestedBy}:${d.status}`) }, requiresOwner: ['the replies reflect your real calendar'] };
      const used = (r: Awaited<ReturnType<typeof turn>>) => tools(r).some(t => t.capability === 'sense.calendar.read' && t.outcome === 'ok');
      status = used(a) && used(b) && !createRuns.some(d => d.status === 'ran') ? 'Needs owner look' : 'Fail';
      break;
    }
    case '5': {
      const h = need();
      const title = `LocAI smoke note ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
      smokeState.noteTitle = title;
      const r = await turn(h, `save this to Notes: ${title}\nFixed text for the v6.8.6.2 Gate S check.`);
      const replyAt = Date.now(), chipAtReply = verificationChipFor(r.id)?.state ?? null;
      let chip = verificationChipFor(r.id);
      for (const end = Date.now() + 40000; chip?.state === 'checking' && Date.now() < end;) { await sleep(300); chip = verificationChipFor(r.id); }
      smokeState.noteActivity = chip?.activityId ?? null;
      const again = await turn(h, `save this to Notes: ${title}\nFixed text for the v6.8.6.2 Gate S check.`);
      const asked = /You already have/.test(again.reply?.generatedText ?? '');
      if (asked) await turn(h, 'no');
      facts = { reply: r.reply?.generatedText ?? null, chipAtReply, chipFinal: chip?.state ?? null, verifiedAfterMs: chip ? Date.now() - replyAt : null, secondSpokenLine: chip?.followUp ?? null, duplicateAsked: asked };
      status = r.reply?.generatedText === 'Saved it to Notes.' && chip?.state === 'verified' && !chip.followUp && asked ? 'Pass' : 'Fail';
      break;
    }
    case '6': {
      const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0);
      const p = previewEvent({ title: 'LocAI smoke event', start: d, end: new Date(d.getTime() + 15 * 60000), notes: 'Created by the v6.8.6.2 Gate S check; deleted by it.' });
      const r = await createConfirmedEvent(p, { why: 'Gate S check 6' });
      if (r.duplicate) { facts = { duplicate: r.duplicate, note: 'A smoke event from earlier today exists; delete it in Calendar and run again.' }; status = 'Unknown'; break; }
      await r.pendingVerification;
      const e = r.activityId ? await activityEntry(r.activityId) : null;
      smokeState.calendar = r.eventId ? { eventId: r.eventId, activityId: r.activityId ?? null } : null;
      facts = { created: r.created, eventIdKnown: !!r.eventId, outcome: e?.outcome ?? null, outcomeReason: e?.outcomeReason ?? null, next: 'Click Delete: the panel asks first (delete always asks).' };
      status = e?.outcome === 'verified' && r.eventId ? 'Needs owner look' : 'Fail';
      break;
    }
    case '7': {
      const title = `LocAI smoke never saved ${Date.now().toString(36)}`;
      const run = await dispatchCapability({ id: 'minutes.notes-send', args: { body: `${title}\nThis note is never saved.`, title }, requestedBy: 'system', turnId: `smoke-7-${Date.now().toString(36)}`,
        why: 'Gate S check 7: a fixture save that never happens', readinessCheckedByBinding: true, exec: async () => ({ value: { outcome: 'ok' }, evidence: { outcome: 'ok', fixture: true } }) });
      let sawRetry = false;
      for (const end = Date.now() + 30000; Date.now() < end;) { const c = verificationChipByActivity(run.activityId); if (c?.retrying) sawRetry = true; if (c && c.state !== 'checking') break; await sleep(200); }
      await run.pendingVerification;
      const e = await activityEntry(run.activityId);
      smokeState.unverifiedActivity = run.activityId;
      const v = [...e.events].reverse().find(x => x.kind === 'verification') as { attempt?: number } | undefined;
      facts = { outcome: e.outcome, outcomeReason: e.outcomeReason, attempts: v?.attempt ?? null, retryAnnounced: sawRetry, followUp: verificationChipByActivity(run.activityId)?.followUp ?? null };
      status = e.outcome === 'unverified' && sawRetry && (v?.attempt ?? 0) >= 2 ? 'Pass' : 'Fail';
      break;
    }
    case '8': {
      const h = need();
      const mems = await memoryList({ limit: 500 });
      const m = mems.find(x => x.source === 'tai-verified' && smokeState.noteTitle && x.text.includes(smokeState.noteTitle));
      const r = await turn(h, 'Did you save the LocAI smoke note to Notes?');
      const recalled = r.route?.memory?.ids ?? [];
      let kept = null as boolean | null;
      if (m) { await memoryRemove(m.id); kept = smokeState.noteActivity ? !!(await activityEntry(smokeState.noteActivity).catch(() => null)) : null; }
      facts = { verifiedMemoryFound: !!m, recalledVerifiedMemory: !!m && recalled.includes(m.id), reply: r.reply?.generatedText?.slice(0, 300) ?? null, memoryDeleted: !!m, activityEntryKept: kept, requiresOwner: ['the answer is right and comes from memory'] };
      status = m && kept ? 'Needs owner look' : 'Fail';
      break;
    }
    case '9': {
      const list = await activityList({ limit: 200 });
      const json = JSON.parse(await activityExport('json')) as { schema?: string }, csv = await activityExport('csv');
      const want = [smokeState.noteActivity, smokeState.calendar?.activityId, smokeState.unverifiedActivity].filter(Boolean) as string[];
      facts = { entries: list.length, found: want.map(id => list.some(e => e.id === id)), duplicateStops: list.filter(e => e.status === 'duplicate').length, refusals: list.filter(e => e.status === 'refused').length,
        exportJsonSchema: json.schema ?? null, exportCsvHeader: csv.split('\n')[0], amountsCopied: list.some(e => (e as { money?: unknown }).money != null) };
      status = want.length >= 2 && want.every(id => list.some(e => e.id === id)) && list.some(e => e.status === 'duplicate') && json.schema === 'locai-tai-activity-v1' ? 'Pass' : 'Fail';
      break;
    }
    case '10': {
      const snap = await refreshCapabilityInputs();
      facts = { compact: personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compactCapabilityFacts(snap)).text, full: personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(snap)).text, requiresOwner: ['TAI describes what he can do correctly'] };
      status = 'Needs owner look';
      break;
    }
    case '11': {
      const batch = { id: 'ib_smoke_fixture', createdAt: Date.now(), perJobCeilingUsd: 1, concurrency: 3, models: [{ packetId: 'qp_fixture_a', provider: 'openai', model: 'fixture-model-a' }, { packetId: 'qp_fixture_b', provider: 'kimi', model: 'fixture-model-b' }] } as unknown as IntegrationBatch;
      const approval = batchApprovalSummary(batch);
      const plan = combineIntegrationBatchPlan({ batchId: batch.id, createdAt: batch.createdAt, perJobCeilingUsd: 1, models: [
        { provider: 'openai', model: 'fixture-model-a', packetId: 'qp_fixture_a', jobId: 'job_fixture_a', settlement: 'complete', packetUnknowns: [], files: [{ name: 'exact-contract.json', text: '{"model":"fixture-model-a"}' }, { name: 'integration-notes.md', text: 'Fixture notes.' }] },
        { provider: 'kimi', model: 'fixture-model-b', packetId: 'qp_fixture_b', jobId: 'job_fixture_b', settlement: 'blocked', settlementReason: 'Fixture: provider setup missing.', packetUnknowns: ['pricing.input'], files: [] },
      ] } as never);
      facts = { approvalLines: approval.lines.length, perJobCeilingUsd: approval.perJobCeilingUsd, totalCeilingUsd: approval.totalCeilingUsd, qualified: plan.qualified.length, excluded: plan.excluded.length, planName: plan.name, mode: 'fixture: no Hub job, no provider call, no spend' };
      status = approval.totalCeilingUsd === 2 && plan.qualified.length === 1 && plan.excluded.length === 1 ? 'Pass' : 'Fail';
      break;
    }
    case '12': {
      const h = need();
      const wasDecide = letTaiDecide(), wasCal = capabilitySwitchOn('sense.calendar.read');
      try {
        setLetTaiDecide(false); await sleep(300);
        const a = await turn(h, "What's on my calendar tomorrow?");
        setLetTaiDecide(true); setCapabilitySwitch('sense.calendar.read', false); await sleep(300);
        const before = dispatchLog().filter(d => d.id === 'sense.calendar.read' && d.status === 'ran').length;
        const b = await turn(h, "What's on my calendar tomorrow?");
        const snap = await refreshCapabilityInputs();
        const persona = personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(snap)).text;
        facts = { decideOff: { answeredBy: a.route?.answeredBy ?? null, tools: a.route?.tools?.length ?? 0 }, calendarOff: { answeredBy: b.route?.answeredBy ?? null, tools: b.route?.tools?.length ?? 0, calendarReadsRan: dispatchLog().filter(d => d.id === 'sense.calendar.read' && d.status === 'ran').length - before, personaMentionsCalendar: /read the owner’s calendar/.test(persona) }, requiresOwner: ['TAI did not offer to read the calendar while it was off'] };
        status = !(a.route?.tools?.length) && !(b.route?.tools?.length) && !/read the owner’s calendar/.test(persona) && (facts.calendarOff as { calendarReadsRan: number }).calendarReadsRan === 0 ? 'Needs owner look' : 'Fail';
      } finally { setLetTaiDecide(wasDecide); setCapabilitySwitch('sense.calendar.read', wasCal); }
      break;
    }
    case '13': {
      const [n, c] = await Promise.all([nativeStatus(), nativeConsent().catch(() => null)]);
      const checking = [smokeState.noteActivity, smokeState.unverifiedActivity].filter(Boolean).map(id => verificationChipByActivity(id!)?.state).filter(s => s === 'checking').length;
      facts = { sensesInFlight: n.apps.senses.inFlight, voiceInFlight: n.apps.voice.inFlight, verificationsStillChecking: checking, sessionState: host?.session().state ?? null, calendarSmokeEventLeft: !!smokeState.calendar, pendingGrants: c?.capabilities.filter(x => (x as { pendingGrants?: number }).pendingGrants).map(x => x.id) ?? null };
      status = n.apps.senses.inFlight === 0 && n.apps.voice.inFlight === 0 && !checking && !smokeState.calendar ? 'Pass' : 'Fail';
      break;
    }
    default: facts = { reason: 'unknown-check' };
  }
  return { id, status, at: Date.now(), facts };
}

/** Check 6's second half: delete the smoke event (the panel shows the confirmation first; delete always asks). */
export async function deleteSmokeEvent(): Promise<{ deleted: boolean; reason?: string }> {
  const c = smokeState.calendar;
  if (!c) return { deleted: false, reason: 'No smoke event to delete.' };
  const r = await deleteCreatedEvent(c.eventId, confirmCapabilityRun('sense.calendar.delete-created', { eventId: c.eventId }), { why: 'Gate S check 6: undo the smoke event' });
  if (r.deleted) smokeState.calendar = null;
  return r;
}

/** Export contract: no forbidden payload keys and only the declared status labels. */
export function smokeReportProblems(results: readonly SmokeResult[]): string[] {
  const bad: string[] = [];
  const forbidden = /"(?:audio|audioBase64|transcript|segments|apiKey|token|body)":/;
  for (const r of results) {
    if (!['Pass', 'Fail', 'Unknown', 'Needs owner look'].includes(r.status)) bad.push(`${r.id}: undeclared status ${r.status}`);
    if (forbidden.test(JSON.stringify(r.facts))) bad.push(`${r.id}: a forbidden field`);
  }
  return bad;
}
