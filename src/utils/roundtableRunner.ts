// ── roundtableRunner.ts (v6.9 S2, Gate B1) — one Roundtable answer, from its first seat to its last, with no page ──
//
// This is the loop that stood inside RoundtableWorkspace.tsx. The Roundtable page and his iPhone's table (tai/link/worldsDesk.ts) both run it, so there is one order of speaking, one
// spend authority, one recovery and one way of booking a Stop. It imports no React and knows no screen: what a host has is given to it (`DebateHost`), what happens is told
// (`DebateEvents`), and the transcript it works on is its own copy. It is sequential by necessity: each seat has to have heard the last.
//
// The decisions it carries, by the build that made them:
//   v6.8.2.2 Lane B   the money is the shared broker's ledger alone; a refusal says its scope: `request` skips that seat, `operation` stops new dispatch once, with one summary
//   v6.5.1, v6.8.2.1  a seat that said nothing, was cut off or only used tools goes on once, inside its turn; one that failed or was refused is never retried
//   v4.8              an empty turn is never kept: one would poison every later request
//   v6.8.8.13 s2      a seat stopped or failed after its request had left still cost something, and is booked; one still at its cap says so in its answer
//   v6.6.6.9          what the room needs is checked before anything is paid; LocAI Source and seat reads go on the shared blackboard
import type { SpeakerRunArgs } from '../components/RoundtableWorkspace';
import type { StructuredConversationFailure } from '../components/ConversationFailure';
import { structuredConversationFailure } from '../components/ConversationFailure';
import type { ChatToolEvent, ProducedFile } from '../types';
import type { UsageReceipt } from './requestTrace';
import type { SeatTurnState } from './roundtableCoverage';
import { budgetSnapshot, takeInterruptedUsage, type BudgetRef } from './inferenceBroker';
import { combineBillingReceipts } from './billingReceipt';
import { bridgeOutcome } from './outcomeBridge';
import { refusalScopeOf } from './budgetErrors';
import { canonicalTextRates } from './exactPricing';
import { isExplicitTicketRequest, LOCAI_TICKET_INSTRUCTION } from './handoffEnvelope';
import { shouldRecoverSeat, applyRecoveryPolicy } from './hubRecovery';
import { usageSpendTruth } from './hubSpendTruth';
import { createLocaiSourceAuthority, type LocaiSourceAuthority } from './locaiSourceAuthority';
import { buildLocaiSourceContext, parseSeatReadRequests, serveSeatReads, LOCAI_SOURCE_SEAT_HINT } from './locaiSourceContext';
import { setTurnSourceRefs, resolveScope } from './memoryTool';
import { outputLimitNotice } from './outputLimit';
import { buildSystemPrompt, type ChatProject } from './projectChat';
import { registryKeyFor } from './providerNames';
import { textTokenEstimate } from './requestUsage';
import { DEFAULT_RECENT_MESSAGE_WINDOW, lastHumanIndex, nextSpeaker, ROUNDTABLE_OUTPUT_ALLOWANCE, seatParamsFor, SPEAKER_META, stanceById, stanceRequirements, systemFor, verdictInstruction, verdictTurnContext, viewFor, viewIdsFor,
  type RoundtableConfig, type RoundtableMessage, type Speaker, type SpeakerTools } from './roundtable';
import { operationStopSummary, spendRefusalLine } from './roundtableSpend';
import { postureEnforces, roundtablePosture, type SpendPosture } from './spendPosture';
import { maybeCreateDraftFromReply } from './workHandoff';
import { persistedTurnActivity } from './workLog';

/** One seat's turn. `index` counts the turns of this answer from 0. */
export interface DebateSeat { speaker: Speaker; model: string; turnId: string; index: number }
export interface SeatCharge { speaker: Speaker; usd: number; projectId: string; model: string; inputTokens?: number; outputTokens?: number; wallMs?: number; receipt?: UsageReceipt }
/** What a host can do for a seat. What it leaves out, the seats do not have. */
export interface DebateHost {
  /** the one sender behind every provider (senders.ts) */ speak: (a: SpeakerRunArgs) => Promise<void>;
  /** the custom functions this seat is offered; `source`: LocAI Source's, when it was authorized for this answer */ toolsFor?: (seat: DebateSeat, source: LocaiSourceAuthority) => SpeakerRunArgs['fileTools'];
  runTool?: (seat: DebateSeat, name: string, args: Record<string, unknown>, ctx: { source: LocaiSourceAuthority; produced: (f: ProducedFile) => void }) => Promise<string>;
  /** provider-side execution, for the Producer */ execution?: (seat: DebateSeat, ctx: { produced: (f: ProducedFile) => void; warned: (line: string) => void }) => Promise<SpeakerRunArgs['execution'] | undefined>;
  /** the model of a seat that has none chosen */ fallbackModel?: (speaker: Speaker) => string;
  /** may the Producer's model and route write files */ producerCanWrite?: boolean;
  /** an owner's explicit ask for a ticket makes a draft in the Work Queue */ drafts?: boolean;
}
export interface DebateEvents {
  onBudget?: (budget: BudgetRef) => void; onSeatStart?: (seat: DebateSeat) => void;
  /** `piece`: what is new; `text`: all of this turn so far */ onChunk?: (piece: string, seat: DebateSeat, text: string) => void;
  /** A turn, his own first one included, as it belongs in the transcript. */ onMessage?: (msg: RoundtableMessage, seat: DebateSeat | null) => void;
  /** What a seat cost, also one that was stopped. Answers with the ledger's own id for it, if it has one. */ onSpend?: (charge: SeatCharge) => string | undefined | void;
  onOutcome?: (speaker: Speaker, state: SeatTurnState) => void; /** advisory: the target was passed, and it goes on */ onNotice?: (line: string) => void;
  /** Why it could not run, stopped, or what came of it; '' takes an earlier one back. */ onError?: (line: string) => void; onDone?: (r: DebateResult) => void;
}
export interface DebateResult { /** what this answer added */ messages: RoundtableMessage[]; stopped: boolean; /** it never began: why */ refused?: string; /** a strict budget ended it: why, and who was not asked */ stop?: string;
  /** what is known of the cost, and whether part of it is not */ spentUsd: number; unknownSpend: boolean }

export async function runRoundtableDebate(o: { project: ChatProject; chatId: string; cfg: RoundtableConfig; transcript: readonly RoundtableMessage[]; seed?: RoundtableMessage; signal: AbortSignal; /** a second, strict ceiling in dollars */ limitUsd?: number | null }, host: DebateHost, on: DebateEvents = {}): Promise<DebateResult> {
  const { project, chatId, cfg, seed, signal } = o, out: DebateResult = { messages: [], stopped: false, spentUsd: 0, unknownSpend: false };
  let live: RoundtableMessage[] = [...o.transcript];
  const keep = (msg: RoundtableMessage, seat: DebateSeat | null) => { live = [...live, msg]; out.messages.push(msg); on.onMessage?.(msg, seat); };
  if (seed) keep(seed, null);

  const posture: SpendPosture = cfg.spendPosture ?? roundtablePosture(project.roundtable), enforce = postureEnforces(posture), actionId = `roundtable-${project.id}-${chatId}-${Date.now()}`, stance = stanceById(project.roundtable?.stanceId);
  /* v6.8.1 corrective §15/§17: the owner's Unknown-price policy for this table reaches the shared broker. v6.8.2 Lane I: unresolved tools are a permission of their own. */
  const budget: BudgetRef = { id: actionId, ceilingUsd: posture.targetUsd, mode: enforce ? 'hard' : 'advisory', allowUnknownPricing: !!cfg.allowUnknownPrice, allowUnresolvedHostedTools: !!cfg.allowUnresolvedTools };
  /** Another ceiling over the whole answer, whatever the table is set to (his iPhone's own Hard Stop). The lower of the two is the one a refusal names. */
  const own: BudgetRef | null = o.limitUsd ? { ...budget, id: `${actionId}-own`, ceilingUsd: o.limitUsd, mode: 'hard' } : null, budgets = own ? [budget, own] : budget, ownRules = !!own && (!enforce || own.ceilingUsd < budget.ceilingUsd);
  const strict = ownRules ? own : enforce ? budget : null, words: SpendPosture = ownRules ? { ...posture, mode: 'hard', targetUsd: own!.ceilingUsd } : posture;
  on.onBudget?.(budget); on.onNotice?.('');
  let operationStop: { line: string; resolution: string } | undefined, advisoryAlerted = false, index = 0;
  const done = (): DebateResult => { out.stopped = signal.aborted; on.onDone?.(out); return out; };

  const missing = stanceRequirements(stance, { seats: [], builder: cfg.builder ?? null, tools: () => [], fileCount: project.files.length, producerCanWrite: cfg.builder ? host.producerCanWrite : undefined }).filter(r => r.kind !== 'web-search');
  if (missing.length) { out.refused = `This stance cannot run yet: ${missing.map(r => r.message).join(' ')}`; on.onError?.(out.refused); return done(); }

  /* v6.2: a table multiplies: one system prompt goes to every seat, and again on later rounds. So the whole of the project's files is an explicit choice; else the list, and
     read_file on demand. LocAI Source is evidence for his latest words, fetched once and shared; it is never handed out whole. */
  const filesMode = cfg.fileContextMode ?? 'index', locaiMode = cfg.locaiSource ?? 'auto', humanNow = [...live].reverse().find(m => m.role === 'user')?.content ?? '';
  const root = resolveScope({ kind: 'roundtable', id: project.id } as never, '').root!; let sourceReceipt: string | undefined, refs: NonNullable<Parameters<typeof setTurnSourceRefs>[1]> = [];
  const source = createLocaiSourceAuthority(humanNow, locaiMode, (receipt, more) => { sourceReceipt = receipt; refs = [...refs, ...more]; setTurnSourceRefs(root, refs, { surface: 'roundtable', conversationId: chatId }); });
  const shared = await buildLocaiSourceContext(humanNow, { mode: locaiMode }), ticketAsked = host.drafts !== false && isExplicitTicketRequest(humanNow); let ticketMade = false, seatReadsServed = 0;
  let context = [buildSystemPrompt(project, undefined, { filesMode }), shared?.context, source.tools.length ? LOCAI_SOURCE_SEAT_HINT : '', ticketAsked ? LOCAI_TICKET_INSTRUCTION : ''].filter(Boolean).join('\n\n');
  refs = shared?.refs ?? []; sourceReceipt = shared?.receipt; setTurnSourceRefs(root, refs.length ? refs : null, { surface: 'roundtable', conversationId: chatId });
  const view = { mode: cfg.transcriptMode ?? 'recent', recentWindow: cfg.recentWindow ?? DEFAULT_RECENT_MESSAGE_WINDOW };

  try {
    while (!signal.aborted) {
      const from = lastHumanIndex(live), speaker = nextSpeaker(cfg, live, from); if (!speaker) break;
      /* A strict target used up before this seat (the ledger's truth, not a counter of a screen's): one stop for the whole operation. */
      if (!operationStop && strict) { const snap = budgetSnapshot(strict); if (snap.remainingUsd <= 1e-4) operationStop = { line: `Hard Stop target $${words.targetUsd.toFixed(2)} reached — known $${snap.settledKnownUsd.toFixed(4)}, held $${(snap.activeReservationUsd + snap.boundedExposureUsd).toFixed(4)}.`, resolution: ownRules ? 'Raise your own Hard Stop, or send another message to start again.' : 'Raise the target, switch to Advisory, or send another message to start a new continuation.' }; }
      if (operationStop) {
        const recent = live.slice(from + 1);
        for (const pending of cfg.participants.filter(p => !recent.some(m => m.speaker === p && m.participation))) {
          const model = cfg.models[pending] ?? '', turnId = `${actionId}-skipped-${pending}`;
          keep({ researchTarget: seed?.researchTarget, role: 'assistant', content: '', ts: Date.now(), speaker: pending, model: cfg.models[pending], turnId, participation: { status: 'skipped', reason: 'Not sent — strict operation stopped (see summary).' },
            failure: structuredConversationFailure('The strict operation stopped before this seat; see the operation summary.', { sentToProvider: false, provider: pending, model: cfg.models[pending] }) }, { speaker: pending, model, turnId, index: index++ });
        }
        break;
      }

      const model = cfg.models[speaker] || host.fallbackModel?.(speaker) || '', turnId = `rt-${Date.now()}-${speaker}`, seat: DebateSeat = { speaker, model, turnId, index: index++ }, startedAt = performance.now(), label = SPEAKER_META[speaker].label;
      on.onSeatStart?.(seat);
      let acc = '', cost = 0, usedIn = 0, usedOut = 0, toolCalls = 0, finishReason: string | undefined, seatFailed = false, failureReason = '', completedWarning = '', failure: StructuredConversationFailure | undefined;
      const receipts: UsageReceipt[] = [], toolEvents: ChatToolEvent[] = [], producedFiles: ProducedFile[] = [], produced = (f: ProducedFile) => { producedFiles.push(f); };
      /* The broker's own price authority and its declared upper bound for this request, for the words of a refusal. */
      const inputBound = textTokenEstimate({ context, live: live.map(m => m.content) }).bound, rate = canonicalTextRates(registryKeyFor(speaker), model, model === 'claude-haiku-5-5' ? inputBound : 0)?.rates;
      const inputRate = rate && model === 'claude-haiku-5-5' ? Math.max(rate.input, ('cacheWrite' in rate ? rate.cacheWrite : 0) ?? 0, ('cacheWrite1h' in rate ? rate.cacheWrite1h : 0) ?? 0) : rate?.input, params = seatParamsFor(cfg, speaker), outputAllowance = params.maxTokens ?? ROUNDTABLE_OUTPUT_ALLOWANCE;
      const projectedUpperUsd = rate ? (inputBound * inputRate! + outputAllowance * rate.output) / 1_000_000 : null; let sentCap = outputAllowance;   // a strict budget may shrink it (anthropic.ts fittedCap)
      const tools: SpeakerTools = { ...(cfg.tools?.[speaker] ?? {}) };
      if (cfg.editorialAssignments?.['Launch Coach'] === speaker && (tools.webSearch || tools.googleSearch)) { tools.webSearch = true; if (speaker === 'gemini') tools.googleSearch = true; }
      const bookEnded = (e: unknown) => { const r = takeInterruptedUsage(e); if (!r) return; receipts.push(r); cost += usageSpendTruth(r).knownUsd; usedIn += r.inputTokens ?? 0; usedOut += r.outputTokens ?? 0; };
      /** What every request of this seat's turn shares: its answer so far, its cost, its end. */
      const heard = { onChunk: (d: string) => { acc += d; on.onChunk?.(d, seat, acc); }, onCost: (usd: number, r?: UsageReceipt) => { cost += usd; if (r) receipts.push(r); }, onUsage: (u: { inputTokens: number; outputTokens: number }) => { usedIn += u.inputTokens; usedOut += u.outputTokens; },
        onFinishReason: (reason: string, cap?: number) => { finishReason = reason; sentCap = cap ?? sentCap; }, signal };
      /* reissue F4: the stance's verdict policy, only where it asks (final round, closing seat). */
      const system = systemFor(speaker, cfg, context) + verdictInstruction(stance, verdictTurnContext(cfg, live, from, speaker));
      try {
        const execution = await host.execution?.(seat, { produced, warned: line => { completedWarning = line; } });
        await host.speak({ ...(execution ? { execution } : {}), speaker, model, ...params, system, messages: viewFor(speaker, live, view),
          identity: { conversationKey: chatId, turnIds: viewIdsFor(speaker, live, view), newTurnId: turnId }, ...heard, onToolEvent: e => { toolEvents.push(e); },
          trace: { actionId, surface: 'roundtable', budget: budgets, requestedTranscriptMode: view.mode, contextExtra: [{ source: `Roundtable project files (${filesMode})`, items: project.files?.length ?? 0, chars: filesMode === 'full' ? (project.files ?? []).reduce((n, f) => n + (f.text?.length ?? 0), 0) : undefined, note: `${cfg.participants.length} participating seats; this system context is sent independently to each seat` }] },
          maxToolRounds: Math.max(1, Math.min(12, cfg.toolRounds ?? 6)), tools, fileTools: host.toolsFor?.(seat, source),
          onFileTool: async (name, args) => { toolCalls += 1; return host.runTool ? host.runTool(seat, name, args, { source, produced }) : 'That tool is not available at this table.'; } });
      } catch (e) {
        seatFailed = true; bookEnded(e);
        /* Stopped before anything left: nothing was said and nothing is owed. */
        if (signal.aborted && !receipts.length && !acc.trim()) break;
        failure = structuredConversationFailure(e, { provider: speaker, model, ...(signal.aborted ? { sentToProvider: true } : {}) }); failureReason = failure.safeMessage;
        const scope = signal.aborted ? undefined : refusalScopeOf(e);
        if (signal.aborted) acc = acc.trim() ? `${acc}\n\n_[Stopped.]_` : `_[Stopped before ${label} answered.]_`;
        else if (scope) {
          const line = spendRefusalLine(e, { speaker: label, model, posture: words, projectedUpperUsd, outputAllowance, estimatedInputTokens: inputBound, rate: rate ?? null }); failureReason = line; failure = { ...failure, safeMessage: line };
          if (scope === 'operation') operationStop = { line, resolution: ownRules ? 'Raise your own Hard Stop, or send another message to start again.' : posture.mode === 'hard' ? 'Switch to Advisory to continue, or send another message to start a new continuation. The unresolved charge stays on the ledger either way.' : 'Send another message to start a new continuation.' };
          acc = acc || `_[${line}]_`;
        } else acc = acc || `_[${label} could not answer: ${e instanceof Error ? e.message : String(e)}]_`;   // one provider failing does not end the table
      }

      /* One continuation inside the turn, for a seat that answered with nothing, was cut off, or only used tools. The broker admits it or refuses it. */
      const verdict = shouldRecoverSeat(acc, toolCalls, finishReason);
      if (!seatFailed && verdict.recover && !signal.aborted && !operationStop && applyRecoveryPolicy(verdict.failureClass ?? 'empty-completion', 0).allow) {
        const goOn = verdict.failureClass === 'truncated' ? 'Continue from where you stopped. Do not restart the answer. Stay inside this same turn.'
          : verdict.failureClass === 'empty-completion-tool-narration' ? 'You used tools but did not produce a settled answer. Give the actual seat contribution now, in prose. Do not call any more tools.' : 'You read the files but did not say anything. Give your answer now, in prose. Do not call any more tools.';
        const cutBy = finishReason;
        try {
          finishReason = undefined;
          await host.speak({ speaker, model, ...params, system, identity: { singleShot: true }, /* over made-up messages: nothing here is a stored turn */
            messages: [...viewFor(speaker, live, view), ...(acc.trim() ? [{ role: 'assistant' as const, content: acc }] : []), { role: 'user' as const, content: goOn }], ...heard, trace: { actionId, surface: 'roundtable', kind: 'recovery', budget: budgets, requestedTranscriptMode: view.mode }, maxToolRounds: 1, tools: {} });
        } catch (e) {
          bookEnded(e);
          /* The budget had no room for the continuation: the answer he paid for stands, cut where it was, and says so. */
          if (acc.trim() && refusalScopeOf(e)) finishReason = cutBy; else { failure = structuredConversationFailure(e, { provider: speaker, model }); failureReason = failure.safeMessage; seatFailed = true; }
        }
      }

      const terminal = shouldRecoverSeat(acc, toolCalls, finishReason);
      if (!seatFailed && terminal.failureClass === 'truncated') acc = `${acc.trim() ? `${acc}\n\n` : ''}${outputLimitNotice(sentCap)}`;
      on.onOutcome?.(speaker, seatFailed ? 'failed' : terminal.failureClass === 'truncated' ? 'truncated' : terminal.recover ? 'unsettled' : 'success');
      const said = acc.trim() ? acc : `_[${label} used tools without adding anything to the conversation]_`, receipt = combineBillingReceipts(receipts), tokens = usedIn || usedOut ? { inputTokens: usedIn, outputTokens: usedOut } : {}, workLog = persistedTurnActivity(turnId);
      keep({ role: 'assistant', content: said, ts: Date.now(), speaker, researchTarget: seed?.researchTarget, ...(sourceReceipt ? { sourceReceipt, sourceRefs: refs.slice(0, 40) } : {}), ...tokens, ...(cost > 0 ? { cost } : {}), receipt, ...(completedWarning ? { deliveryWarning: completedWarning } : {}),
        participation: { status: seatFailed ? (failure?.sentToProvider ? 'failed' : 'skipped') : 'completed', reason: failureReason || undefined }, ...(failure ? { failure } : {}), provider: speaker === 'anthropic' ? 'claude' : speaker, model, elapsedMs: Math.round(performance.now() - startedAt), turnId,
        ...(toolEvents.length ? { toolEvents } : {}), ...(workLog.length ? { workLog } : {}), ...(producedFiles.length ? { producedFiles } : {}) } as RoundtableMessage, seat);

      if (ticketAsked && !ticketMade) {
        const t = await maybeCreateDraftFromReply(humanNow, said, { origin: { surface: 'roundtable', conversationId: chatId, turnId, seat: label, model }, sourceRefs: refs });
        if (t) { ticketMade = true; on.onError?.(`Draft ticket ${t.id} added to Work Queue by ${label}'s reply — review and confirm it before routing.`); }
      }
      /* A seat's bounded follow-up read goes on the blackboard for the seats after it (at most 4 in one answer). */
      if (source.tools.length && seatReadsServed < 4) {
        const asked = parseSeatReadRequests(said).slice(0, 4 - seatReadsServed);
        if (asked.length) { const served = await serveSeatReads(asked, label); seatReadsServed += asked.length; context = `${context}\n\n${served.blocks.join('\n\n')}`; refs = [...refs, ...served.refs]; setTurnSourceRefs(root, refs, { surface: 'roundtable', conversationId: chatId, seat: label }); }
      }
      out.spentUsd += cost; if (receipt ? usageSpendTruth(receipt).unresolved : !cost && failure?.sentToProvider !== false && !receipts.length) out.unknownSpend = true;
      const booked = receipts.length || usedIn || usedOut || cost > 0 ? on.onSpend?.({ speaker, usd: cost, projectId: project.id, model, receipt, ...tokens, wallMs: Math.round(performance.now() - startedAt) }) : undefined;
      if (booked) bridgeOutcome({ surface: 'roundtable', executionIds: [booked], status: signal.aborted ? 'abandoned' : seatFailed ? 'failed' : 'succeeded', projectId: project.id, conversationId: chatId, taskId: turnId, failureClass: seatFailed && !signal.aborted ? 'seat-failed' : undefined });
      /* Advisory: one loud notice when known spend crosses the target; nothing is stopped by it. */
      if (!enforce && !advisoryAlerted && posture.targetUsd > 0) {
        const snap = budgetSnapshot(budget);
        if (snap.settledKnownUsd >= posture.targetUsd - 1e-9) { advisoryAlerted = true; on.onNotice?.(`Advisory: known spend $${snap.settledKnownUsd.toFixed(4)} passed your $${posture.targetUsd.toFixed(2)} target. Continuing authorized work — charges may exceed the target${snap.exposures.some(x => x.amountUsd == null) ? ', and some charges are still unresolved' : ''}.`); }
      }
    }
  } finally {
    const recent = live.slice(lastHumanIndex(live) + 1), skipped = recent.filter(m => m.participation?.status === 'skipped');
    if (skipped.length && recent.some(m => m.participation?.status === 'completed')) on.onError?.('');
    /* At most one explanation for the whole operation, with the seats that were not asked. */
    if (operationStop) { out.stop = operationStopSummary(operationStop, skipped.map(m => SPEAKER_META[m.speaker as Speaker]?.label ?? String(m.speaker))); on.onError?.(out.stop); }
    done();
  }
  return out;
}
