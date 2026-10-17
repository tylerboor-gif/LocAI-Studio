// ── acceptance.ts (v6.8.5) — Test Lab Acceptance checks and the exportable report ──
//
// One smoke check per native capability, each runnable alone and non-destructive by default. Milestones add their
// checks here; the Mac loop a check belongs to is recorded so the owner runs only that loop's checks.
// The report holds statuses, timings, versions and the environment fingerprint. It never holds personal content:
// no transcripts, calendar titles or screen text; checks record counts and hashes instead.
import { APP_VERSION } from '../../types';
import { nativeCapabilities, nativeInvoke, nativeSmokeRestart, nativeStatus, type NativeStatus } from './nativeClient';
import { runSyntheticStall, getStallSnapshot, startStallMonitor } from '../perf/stallMonitor';

export type CheckStatus = 'not-run' | 'running' | 'pass' | 'fail' | 'needs-owner' | 'not-applicable';
export type MacLoop = 'A' | 'B' | 'C' | 'Final';
export interface CheckOutcome { status: Exclude<CheckStatus, 'not-run' | 'running'>; detail: string; metrics?: Record<string, number | string | boolean | null>; ownerQuestion?: string }
export interface AcceptanceCheck { id: string; capability: string; loop: MacLoop; title: string; passMeans: string; run: () => Promise<CheckOutcome> }
export interface CheckRecord { id: string; capability: string; loop: MacLoop; status: CheckStatus; detail: string; metrics?: CheckOutcome['metrics']; ownerQuestion?: string; ownerAnswer?: 'yes' | 'no'; ms?: number; at?: string }

const FIXED_SENTENCE = 'This is TAI, speaking through LocAI Voice on this Mac.';
const LONG_SENTENCE = 'This is a longer sentence so that you can interrupt TAI in the middle of it. Keep listening, and the speech should stop the moment LocAI sends interrupt.';

const micState = (s: NativeStatus): string => {
  const voice = s.apps.voice.manifest?.find(m => m.id === 'voice');
  const p = voice?.permission as { microphone?: string } | undefined;
  return p?.microphone ?? 'Unknown';
};

export const ACCEPTANCE_CHECKS: AcceptanceCheck[] = [
  {
    id: 'broker-supervision', capability: 'Broker supervision', loop: 'A', title: 'Both apps answer; a killed LocAI Senses comes back',
    passMeans: 'Both answer hello and capabilities; Senses restarts within backoff; receipts written',
    async run() {
      const caps = await nativeCapabilities(true);
      const down = (['voice', 'senses'] as const).filter(a => caps.apps[a]?.state !== 'ready');
      if (down.length) return { status: 'fail', detail: `Not running: ${down.map(a => `${a} (${caps.apps[a]?.lastError ?? caps.apps[a]?.state})`).join(', ')}` };
      const ping = await Promise.all((['voice', 'senses'] as const).map(a => nativeInvoke(a, 'system', 'ping', {}, { deadlineMs: 3000 })));
      const restart = await nativeSmokeRestart('senses');
      return { status: restart.ok && ping.every(p => p.receipt?.resultClass === 'ok') ? 'pass' : 'fail', detail: `Both apps answered; Senses restarted in ${restart.restartedInMs} ms.`, metrics: { voicePingMs: ping[0].receipt.ms, sensesPingMs: ping[1].receipt.ms, restartMs: restart.restartedInMs, receipts: ping.length } };
    },
  },
  {
    id: 'voice-identity', capability: 'Voice', loop: 'A', title: 'The microphone belongs to LocAI Voice, not Terminal',
    passMeans: 'LocAI Voice holds the microphone permission under its own identity; System Settings lists LocAI Voice',
    async run() {
      const s = await nativeStatus();
      if (s.apps.voice.state !== 'ready') await nativeInvoke('voice', 'system', 'ping', {}, { deadlineMs: 15000 });
      const after = await nativeStatus();
      const mic = micState(after), bundle = after.apps.voice.hello?.build?.bundle ?? 'Unknown';
      const signing = after.lastBuild?.signing?.identity ?? 'Unknown';
      if (mic === 'granted') return { status: 'needs-owner', detail: `LocAI Voice (${bundle}) holds the microphone permission. Signing: ${signing}.`, metrics: { microphone: mic, bundle, signing }, ownerQuestion: 'Open System Settings → Privacy & Security → Microphone. Is "LocAI Voice" listed and switched on?' };
      if (mic === 'not-requested') return { status: 'needs-owner', detail: 'macOS has not asked yet. Start a Local Apple voice session once; macOS should ask about "LocAI Voice". Then run this check again.', metrics: { microphone: mic, bundle, signing } };
      return { status: 'fail', detail: `Microphone permission for LocAI Voice is ${mic}.`, metrics: { microphone: mic, bundle, signing } };
    },
  },
  {
    id: 'voice-speak', capability: 'Voice', loop: 'A', title: 'TAI speaks a fixed sentence through LocAI Voice',
    passMeans: 'Speech heard',
    async run() {
      const r = await nativeInvoke('voice', 'voice', 'speak', { utteranceId: `smoke-${Date.now()}`, text: FIXED_SENTENCE }, { deadlineMs: 5000 });
      return { status: 'needs-owner', detail: 'LocAI Voice accepted the sentence.', metrics: { acceptMs: r.receipt.ms }, ownerQuestion: `Did you hear: “${FIXED_SENTENCE}”?` };
    },
  },
  {
    id: 'voice-interrupt', capability: 'Voice', loop: 'A', title: 'Interrupting stops speech at once',
    passMeans: 'Interrupt stops audio within one frame',
    async run() {
      await nativeInvoke('voice', 'voice', 'speak', { utteranceId: `smoke-int-${Date.now()}`, text: LONG_SENTENCE }, { deadlineMs: 5000 });
      await new Promise(r => setTimeout(r, 1500));
      const r = await nativeInvoke<{ wasSpeaking?: boolean }>('voice', 'voice', 'interrupt', { cause: 'stop-control' }, { deadlineMs: 3000 });
      return { status: r.result.wasSpeaking ? 'needs-owner' : 'fail', detail: r.result.wasSpeaking ? `Interrupt acknowledged in ${r.receipt.ms} ms while speaking.` : 'LocAI Voice was not speaking when interrupt arrived.', metrics: { interruptMs: r.receipt.ms, roundTripMs: r.receipt.roundTripMs ?? null }, ownerQuestion: 'Did the speech stop immediately, mid-sentence?' };
    },
  },
  {
    id: 'stall-monitor', capability: 'Stall monitor', loop: 'A', title: 'A deliberate 300 ms stall raises the badge with attribution',
    passMeans: 'Badge appears with attribution',
    async run() {
      startStallMonitor();
      const { observedBy, stall } = await runSyntheticStall(300);
      const badge = getStallSnapshot().badge;
      return { status: badge && stall.durationMs >= 250 ? 'pass' : 'fail', detail: `Recorded ${stall.durationMs} ms by ${observedBy}; attribution: ${stall.attribution}.`, metrics: { stallMs: stall.durationMs, observedBy, browserObserved: observedBy !== 'synthetic-measured' } };
    },
  },
];

export const checksForLoop = (loop: MacLoop | 'all') => ACCEPTANCE_CHECKS.filter(c => loop === 'all' || c.loop === loop);

export async function runCheck(check: AcceptanceCheck): Promise<CheckRecord> {
  const t = Date.now();
  try {
    const o = await check.run();
    return { id: check.id, capability: check.capability, loop: check.loop, status: o.status, detail: o.detail, metrics: o.metrics, ownerQuestion: o.ownerQuestion, ms: Date.now() - t, at: new Date().toISOString() };
  } catch (e) {
    return { id: check.id, capability: check.capability, loop: check.loop, status: 'fail', detail: String((e as Error)?.message ?? e).slice(0, 400), ms: Date.now() - t, at: new Date().toISOString() };
  }
}

/** An owner answer turns needs-owner into pass or fail; nothing else may be overridden. */
export function applyOwnerAnswer(r: CheckRecord, answer: 'yes' | 'no'): CheckRecord {
  if (r.status !== 'needs-owner' && !r.ownerAnswer) return r;
  return { ...r, ownerAnswer: answer, status: answer === 'yes' ? 'pass' : 'fail' };
}

export interface AcceptanceReport {
  schema: 'locai-native-acceptance/1'; generatedAt: string; locaiVersion: string;
  fingerprint: { macOS: { version: string; build: string }; brokerBuilds: Record<string, string>; signing: string; nativeMode: string };
  checks: CheckRecord[]; summary: Record<CheckStatus, number>;
}
export function buildAcceptanceReport(records: CheckRecord[], status: NativeStatus | null): AcceptanceReport {
  const os = status?.apps.senses.hello?.os ?? status?.apps.voice.hello?.os ?? null;
  const summary = { 'not-run': 0, running: 0, pass: 0, fail: 0, 'needs-owner': 0, 'not-applicable': 0 } as Record<CheckStatus, number>;
  for (const r of records) summary[r.status]++;
  return {
    schema: 'locai-native-acceptance/1', generatedAt: new Date().toISOString(), locaiVersion: APP_VERSION,
    fingerprint: { macOS: { version: os?.version ?? 'Unknown', build: os?.build ?? 'Unknown' }, brokerBuilds: Object.fromEntries((['voice', 'senses'] as const).map(a => [a, status?.apps[a].hello?.build?.id ?? 'Unknown'])), signing: status?.lastBuild?.signing?.identity ?? 'Unknown', nativeMode: status?.mode ?? 'Unknown' },
    checks: records.map(({ id, capability, loop, status: s, detail, metrics, ownerQuestion, ownerAnswer, ms, at }) => ({ id, capability, loop, status: s, detail, metrics, ownerQuestion, ownerAnswer, ms, at })),
    summary,
  };
}
export const acceptanceFileName = (d = new Date()) => `locai-native-acceptance-${d.toISOString().slice(0, 10)}.json`;
