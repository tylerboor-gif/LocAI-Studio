// ── modelDecisionCheck.ts (v6.8.8.12 session 2A, B2) — the Decision check of a new model's card ──
// Does the page really say what the card says? The evidence is the very passages TIA read each fact from (modelDiscovery
// PacketFact `passage`), never the card's own words back again. A fact entered by hand has no passage, so it is not asked about,
// and the card says how many were left out. Public pages only: nothing of Ty's is in the request.
import { packetFor, PACKET_FIELDS, type PacketFact } from './modelDiscovery';
import { FIELD_LABEL, intakeKey, type IntakeField, type IntakeModel } from './modelIntake';
import { contentKey, runDecisionCheck, SURE, yesNo, type CheckItem, type CheckReady, type DecisionCheckResult } from './decisionCheck';
import { providerName } from './providerNames';

interface Stated { field: IntakeField; label: string; value: string; passage: string; url: string }
const statedOf = (f: PacketFact | undefined): { value: string; passage?: string; url: string } | null =>
  !f ? null : f.candidate ? { value: f.candidate.stated, passage: f.candidate.passage, url: f.candidate.sourceUrl } : f.status === 'known' ? { value: f.stated ?? String(f.value), passage: f.passage, url: f.sourceUrl ?? '' } : null;

export interface ModelCheckPlan { items: CheckItem[]; input: string; /** facts on the card with no passage behind them */ byHand: string[] }
export function modelCheckPlan(m: Pick<IntakeModel, 'provider' | 'model'>): ModelCheckPlan {
  const facts = (packetFor(m.provider === 'gpt' ? 'openai' : m.provider, m.model)?.facts ?? {}) as Partial<Record<IntakeField, PacketFact>>, name = `${m.model} (${providerName(m.provider)})`;
  const fields = [...new Set([...PACKET_FIELDS, ...Object.keys(facts)])] as IntakeField[];
  const known = fields.flatMap((field): Array<Omit<Stated, 'passage'> & { passage?: string }> => { const s = statedOf(facts[field]); return s ? [{ field, label: FIELD_LABEL[field] ?? field, ...s }] : []; });
  const checked = known.filter((s): s is Stated => !!s.passage), byHand = known.filter(s => !s.passage).map(s => s.label);
  if (!checked.length) return { items: [], input: '', byHand };
  const card = (f: IntakeField) => known.find(s => s.field === f)?.value;
  const id = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);
  const items: CheckItem[] = checked.map(s => yesNo(id(s.field), s.label, `Do the passages state that the ${s.label.toLowerCase()} of the model ${name} is "${s.value}"? Answer about this exact model only, not another model or tier named in the same table.`, true,
    { good: `The page says ${s.value}.`, bad: `The page does not clearly say ${s.value}.` }));
  if (checked.some(s => /^(pricing|limits)\./.test(s.field)))
    items.push(yesNo('contradiction', 'Prices and limits agree', `The card gives these for ${name}: ${checked.filter(s => /^(pricing|limits)\./.test(s.field)).map(s => `${s.label}: ${s.value}`).join('; ')}. Does any passage give a different price or limit for this same model at its standard rate?`, false,
      { good: 'No passage gives another price or limit.', bad: 'A passage gives another price or limit.' }));
  const fast = card('pricing.fast' as IntakeField);
  items.push(fast ? yesNo('fast', 'Fast mode', `Do the passages say that ${name} has a fast mode or priority tier on the provider's own API?`, true, { good: 'The page confirms a fast mode on the provider’s own API.', bad: 'The page does not confirm a fast mode on the provider’s own API.' })
    : yesNo('fast', 'Fast mode', `Do the passages say that ${name} has a fast mode or priority tier on the provider's own API?`, false, { good: 'No fast mode is stated, and the card has none.', bad: 'The page speaks of a fast mode; the card has none.' }));
  const audio = /audio/i.test(card('modalities.input') ?? '');
  items.push(yesNo('audio', 'Audio input', `Do the passages say that ${name} accepts audio as input?`, audio, audio ? { good: 'The page confirms audio input.', bad: 'The card says it takes audio; the page does not confirm it.' } : { good: 'No audio input is stated, and the card has none.', bad: 'The page speaks of audio input; the card does not list it.' }));
  const WAYS = { always_on: 'always on', adaptive: 'adaptive: it decides how much', can_be_turned_off: 'on, and can be turned off', no_thinking: 'none', not_stated: '' } as const;
  items.push({ label: 'How it thinks', question: { id: 'how_it_thinks', kind: 'categorical', choices: Object.keys(WAYS), instructions: `According to the passages, how does thinking (reasoning) work on ${name}? always_on: it always thinks and this cannot be turned off. adaptive: it decides for itself how much to think. can_be_turned_off: a setting turns thinking off. no_thinking: it does not think. not_stated: the passages do not say.` },
    read: a => { const said = WAYS[String(a.value) as keyof typeof WAYS] ?? '', p = a.distribution?.find(d => d.value === a.value)?.probability ?? a.confidence, on = card('thinking');
      return said ? { state: (p ?? 0) >= SURE ? 'pass' : 'unsure', words: `The page says: ${said}.${on ? ` The card says: ${on}.` : ''}`, probability: p } : { state: 'warn', words: `The page does not say how it thinks.${on ? ` The card says: ${on}.` : ''}`, probability: p }; } });
  const input = JSON.stringify({ model: m.model, provider: providerName(m.provider), passages: checked.map(s => ({ read_for: s.label, page: s.url, text: s.passage })) });
  return { items, input, byHand };
}

/* ── the answers, kept on this Mac for exactly the evidence they were about ── */
const KEY = 'locai:new-models:decision-check:v1', KEEP = 30;
type Kept = DecisionCheckResult & { evidence: string };
let kept: Record<string, Kept> | null = null, revision = 0;
const checkRevisions = new Map<string, number>();
const running = new Set<string>(), listeners = new Set<() => void>();
const changed = (key?: string) => { revision++; if (key) checkRevisions.set(key, (checkRevisions.get(key) ?? 0) + 1); for (const f of [...listeners]) f(); };
const load = (): Record<string, Kept> => { if (!kept) { try { kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Kept>; } catch { kept = {}; } } return kept ?? {}; };
export const subscribeModelChecks = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const modelChecksRevision = (): number => revision;
/** v6.8.8.12 s2B (0.3): changes only when THIS model's check does, so another model's check draws no other card. */
export const modelCheckRevision = (key: string): number => checkRevisions.get(key) ?? 0;
export const modelCheckRunning = (m: Pick<IntakeModel, 'provider' | 'model'>): boolean => running.has(intakeKey(m));
const evidenceOf = (p: ModelCheckPlan) => contentKey({ input: p.input, asked: p.items.map(i => [i.label, (i.question as { instructions: string }).instructions]) });
/** The check of the card as it stands, or null: facts that changed since are not vouched for by an older answer. */
export function modelCheckOf(m: Pick<IntakeModel, 'provider' | 'model'>, plan: ModelCheckPlan = modelCheckPlan(m)): DecisionCheckResult | null {
  const k = load()[intakeKey(m)];
  return k && plan.items.length && k.evidence === evidenceOf(plan) ? k : null;
}
export async function checkModel(m: Pick<IntakeModel, 'provider' | 'model'>, o: { ready?: CheckReady; onSpend?: (usd: number, provider: string) => void } = {}): Promise<void> {
  const key = intakeKey(m), plan = modelCheckPlan(m);
  if (running.has(key) || !plan.items.length) return;
  running.add(key); changed(key);
  try {
    const r = await runDecisionCheck({ items: plan.items, input: plan.input, purpose: { space: 'new-models', operation: 'model-decision-check', reason: 'Owner pressed Decision check on a new model', contextRef: key }, ...(o.ready ? { ready: o.ready } : {}), onSpend: o.onSpend });
    const all = { ...load(), [key]: { ...r, evidence: evidenceOf(plan) } };
    kept = Object.fromEntries(Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP));
    try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* shown for this run only */ }
  } finally { running.delete(key); changed(key); }
}
export function resetModelChecksForTests(): void { kept = null; running.clear(); changed(); }
