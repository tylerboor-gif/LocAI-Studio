// ── brains/paidChoice.ts (v6.8.8.7 session 4, Gate P) — the paid brain's line-up and his choice, for this run of LocAI only ──
// Split from brains/paidBrain.ts so the brain list, the rail's accent and the chip can read the choice without loading the
// engines. The paid brain (paidBrain.ts) re-exports all of it; nothing here sends anything.
//   · P1: choosing the "Apple + Paid Cloud" card is the choice (setPaidChoice); another card clears it. It lives in this
//     module's memory only: never written anywhere, so after a restart the card she had before is selected.
//   · P4: the latest line-up as pills, each with the settings its record allows; Hydrogen for Gemini and Sonnet 5.6 for Claude.
//   · P7: the record's own tools as toggles, all off.
import { resolveOrigin } from '../origin/turnOrigin';   // v6.8.8.13 s5 (Gate 0)
import { GEMINI_EXACT_CONTRACTS } from '../../../data/geminiArgonContract';
import { contractsOf } from '../../../data/exactModelContracts';
import { admittedSpeed } from '../../fastMode';

export type PaidProvider = 'gemini' | 'anthropic';
export interface PaidModel {
  provider: PaidProvider; id: string; label: string;
  /** The most output the record allows, in tokens (thinking included for Gemini). */ maxOutput: number;
  /** Thinking levels (Gemini) or effort levels (Claude), as the record names them, and its default. */ levels: readonly string[]; defaultLevel: string; levelName: 'Thinking' | 'Effort';
  /** The provider's own tools the record documents (L3 offers them as toggles). */ hostedTools: readonly string[];
}
/** [default] The model pre-selected inside the card (the seat's default stays the private cloud). */
export const PAID_DEFAULT_MODEL = 'gemini-4-hydrogen';
/** [default] v6.8.8.7 s4 (P4): the model each provider's pill starts on: Hydrogen for Gemini, Sonnet 5.6 for Claude (v6.8.8.13 s2,
 *  Ty's ruling; it was 5.5, at the same price). Where he starts, never what he chose: a model he picked stays picked. */
export const PAID_DEFAULT_OF: Readonly<Record<PaidProvider, string>> = Object.freeze({ gemini: 'gemini-4-hydrogen', anthropic: 'claude-sonnet-5-6' });
/** v6.8.8.7 s5 (U5, the planner's proposal): the level the card starts on: the lowest thinking or effort level the model's
 *  record allows, quickest for a spoken answer (Hydrogen's first sound came 9 to 11 s after his words at its default, high).
 *  His own choice this run still wins. Pure. */
const LEVEL_ORDER = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
export const spokenLevel = (m: Pick<PaidModel, 'levels' | 'defaultLevel'>): string => [...m.levels].sort((a, b) => (LEVEL_ORDER.indexOf(a) + 1 || 99) - (LEVEL_ORDER.indexOf(b) + 1 || 99))[0] ?? m.defaultLevel;
/** [default] Output asked of a deep turn: a spoken answer, well under every record's cap. */
export const PAID_DEFAULT_OUTPUT = 4096;
const PROVIDER_NAME: Record<PaidProvider, string> = { gemini: 'Gemini', anthropic: 'Claude' };
/** v6.8.8.7 s4 (P4, Ty 12-08): the line-up in his order. v6.8.8.11 s5 (Gate 0.5): an order only, never a gate. */
export const PAID_LINEUP: readonly string[] = Object.freeze(['gemini-4-argon', 'gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-neon', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2']);

/* v6.8.8.11 s5 (Gate 0.5). Cause (Ty, 12-22): a model the Hub's New Model Intake added was invisible to TIA, because the
   line-up above decided which records were offered at all. Every record that can hold a conversation is offered now. One he
   has not placed in the line-up comes first in its provider's group, newest first, then the line-up in its order. */
type Dated = PaidModel & { at: string };
const talks = (x: { input?: readonly string[]; output?: readonly string[] }) => (x.input ?? ['text']).includes('text') && (x.output ?? ['text']).includes('text');
function ordered(models: Dated[]): PaidModel[] {
  const place = (m: Dated) => PAID_LINEUP.indexOf(m.id);
  return models.sort((a, b) => { const x = place(a), y = place(b); return x < 0 && y < 0 ? (a.at < b.at ? 1 : a.at > b.at ? -1 : 0) : x - y; }).map(({ at: _at, ...m }) => m);
}
/** Every paid model LocAI holds a record for and can talk with (none retired): Gemini's, then Claude's, each newest addition first. */
export function paidModels(): PaidModel[] {
  const gemini = GEMINI_EXACT_CONTRACTS.filter(c => c.supportedNeeds.includes('text')).map((c): Dated => ({ at: c.verifiedOn, provider: 'gemini', id: c.id, label: c.label, maxOutput: c.synchronousOutput, levels: c.thinkingLevels, defaultLevel: c.defaultThinking, levelName: 'Thinking', hostedTools: c.tools }));
  const claude = contractsOf('anthropic').filter(c => c.lifecycle !== 'retired' && talks(c)).map((c): Dated => ({ at: c.released ?? c.verifiedOn, provider: 'anthropic', id: c.model, label: c.label, maxOutput: c.maxOutput ?? PAID_DEFAULT_OUTPUT, levels: c.efforts, defaultLevel: c.defaultEffort, levelName: 'Effort', hostedTools: c.hostedTools === 'unknown' ? [] : c.hostedTools }));
  return [...ordered(gemini), ...ordered(claude)];
}
export const paidModelOf = (id: string | null | undefined): PaidModel | undefined => paidModels().find(m => m.id === id);
export const providerName = (p: PaidProvider) => PROVIDER_NAME[p];

/* ── P7 (L3.1): the chosen model's own tools, from its record, as toggles (all off) ──
   Offered: the record's tools that run with a switch alone. Not offered: computer use (not in this build), the provider's
   function calling (that is her own turn tools, P8), a file-search store and remote MCP servers (each needs something he
   has not set up), and tool search (a way of loading tools, not a tool). */
const TOOL_WORDS: Readonly<Record<string, string>> = Object.freeze({ googleSearch: 'Google Search', webSearch: 'Web search', urlContext: 'Read a page', codeExecution: 'Run code', codeInterpreter: 'Run code', mapsGrounding: 'Google Maps' });
const OFFERED: Readonly<Record<PaidProvider, readonly string[]>> = Object.freeze({ gemini: ['googleSearch', 'urlContext', 'codeExecution', 'mapsGrounding'], anthropic: ['webSearch', 'urlContext', 'codeInterpreter'] });
/** The tools a model's card offers as toggles, from its record. Pure. */
export const paidToolOffers = (m: PaidModel): Array<{ id: string; label: string }> => OFFERED[m.provider].filter(t => m.hostedTools.includes(t)).map(id => ({ id, label: TOOL_WORDS[id] ?? id }));
export const paidToolWord = (id: string) => TOOL_WORDS[id] ?? id;

/* ── the choice: this run of LocAI only (L1.2) ── */
export interface PaidChoice { model: string; level: string; maxOutput: number; /** P7: his hosted tools on (ids from paidToolOffers); none by default */ tools?: string[]; /** v6.8.8.12 s2A (A2): fast mode for this model, off until he turns it on; another model starts without it */ fast?: boolean }
let choice: PaidChoice | null = null, revision = 0;
const listeners = new Set<() => void>();
export const notePaidChoiceChanged = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks the choice */ } } };
export const paidChoice = (): PaidChoice | null => choice;
export const subscribePaidChoice = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const paidChoiceRevision = () => revision;
/** A choice as LocAI holds it. A level or output the record does not allow is refused, never rounded. */
export function admitPaidChoice(c: PaidChoice): PaidChoice {
  const m = paidModelOf(c.model);
  if (!m) throw new Error('LocAI holds no record for that model.');
  if (!m.levels.includes(c.level)) throw new Error(`${m.label} takes ${m.levelName.toLowerCase()} ${m.levels.join(', ')}.`);
  if (!Number.isInteger(c.maxOutput) || c.maxOutput < 256 || c.maxOutput > m.maxOutput) throw new Error(`${m.label} takes 256 to ${m.maxOutput.toLocaleString('en-US')} output tokens.`);
  const offered = paidToolOffers(m).map(t => t.id), wrong = (c.tools ?? []).filter(t => !offered.includes(t));
  if (wrong.length) throw new Error(`${m.label} does not offer ${wrong.map(paidToolWord).join(', ')} here.`);
  return { ...c, tools: [...new Set(c.tools ?? [])], ...(c.fast ? { fast: admittedSpeed(m.provider, c.model, 'fast') === 'fast' } : {}) };
}
/** Ty chose (or cleared) the paid brain. */
export function setPaidChoice(c: PaidChoice | null): void {
  choice = c ? admitPaidChoice(c) : null;
  if (choice) lastChosen = { ...choice };
  notePaidChoiceChanged();
}
/* v6.8.8.13 s5 (Gate 0) [Ty, 24 December: a paired phone may choose a paid brain while the Mac is on a free one, for the phone's own messages
   only]. A phone's choice is not kept here: the launcher keeps it by phone and sends it with each of that phone's messages, and it is bound to
   that one turn (origin/turnOrigin.ts). Whatever decides or answers a turn asks for the choice of that turn, so a message typed or spoken at
   the Mac, before, after or between, is answered by the Mac's own. */
/** A turn, by its id or by its own abort signal. */
export interface TurnRef { turnId?: string; signal?: AbortSignal }
/** The paid brain chosen for this turn: its phone's, when the turn came from one that chose; else the Mac's (null: none). */
export const paidChoiceFor = (turn?: TurnRef): PaidChoice | null => { const o = turn && (turn.turnId || turn.signal) ? resolveOrigin(turn).origin : null; return o?.kind === 'remote' && o.paid ? o.paid : choice; };
/** Its name, or null. */
export const paidNameFor = (turn?: TurnRef): string | null => { const c = paidChoiceFor(turn); return c ? paidModelOf(c.model)?.label ?? null : null; };

/** The chosen model's name, or null (her line before it answers; the pills when she asks). */
export const paidName = (): string | null => (choice ? paidModelOf(choice.model)?.label ?? null : null);
export function resetPaidChoiceForTests(): void { choice = null; lastChosen = null; revision = 0; }

/* ── P1: the card is the choice ── */
/** The settings the card shows and applies: the last ones he chose this run, else the line-up's default (Hydrogen). */
let lastChosen: PaidChoice | null = null;
export function paidDraft(): PaidChoice {
  if (choice) return { ...choice };
  if (lastChosen) return { ...lastChosen };
  const m = paidModelOf(PAID_DEFAULT_MODEL) ?? paidModels()[0]!;
  return { model: m.id, level: spokenLevel(m), maxOutput: Math.min(PAID_DEFAULT_OUTPUT, m.maxOutput), tools: [] };
}
/** The draft for a provider's pill: that provider's default model, with its record's default level and his output. Pure over the draft. */
export function draftFor(provider: PaidProvider, from: PaidChoice = paidDraft()): PaidChoice {
  const m = paidModelOf(PAID_DEFAULT_OF[provider]) ?? paidModels().find(x => x.provider === provider)!;
  return { model: m.id, level: spokenLevel(m), maxOutput: Math.min(from.maxOutput, m.maxOutput), tools: [] };
}
/** P6: why the paid card cannot be selected now (Zero-egress), or null. */
export const paidCardBlocked = (blocked: { zeroEgress: boolean }): string | null => blocked.zeroEgress ? 'Zero-egress is on, so nothing leaves this Mac. Turn it off in Abilities to choose a paid model.' : null;
/** Selecting the card (on) or another card (off). On: his last settings this run, or the default. */
export function selectPaidCard(on: boolean): void {
  if (!on) { if (choice) lastChosen = { ...choice }; if (choice) setPaidChoice(null); return; }
  setPaidChoice(paidDraft());
}
