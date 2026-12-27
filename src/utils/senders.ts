import { ROUNDTABLE_OUTPUT_ALLOWANCE } from './roundtable';
import { admittedSpeed } from './fastMode';
import {qwenUsesResponses} from './alibaba';
import { inferenceFetch, settleInferenceResponse, carryInterruptedUsage } from './inferenceBroker';
import { hostedToolOptions, lastRequestTools, type ToolSwitches } from './modelRequestOptions';
import { isHitlComputer } from './appTools';
import { canonicalTextRates, deepSeekSettlementPrice } from './exactPricing';
import { newActionId, type UsageReceipt } from './requestTrace';
import { combineBillingReceipts } from './billingReceipt';
import { executionAllowance } from './executionAllowance';
import { executeBinding } from './executionBinding';
import React from 'react';
import type { GeminiChatConfig } from '../components/GeminiChatConfigPanel';
import type { SendArgs } from '../components/ProjectWorkspace';
import type { SpeakerRunArgs } from '../components/RoundtableWorkspace';
import type { Speaker } from './roundtable';
import type { RunAppToolFn } from './runAppTool';
import { CHAT_MODELS } from '../types';
import { logWork } from '../utils/workLog';
import { runClientTool } from '../utils/toolBridge';
import { resolveTemperature, thinkingBudgetFor, thinkingFor } from '../utils/modelCapabilities';
import { resolveProductionRequest, type ContractSurface } from '../utils/modelContract';
import { registryKeyFor } from '../utils/providerNames';
import { sendClaudeMessage, clampThinkingBudget } from '../utils/anthropic';
import { geminiTurn } from './geminiTurn';
import { AUDIO_MIME, generateContentParts } from './geminiContent';
import { compatProvider, sendChatMessage } from '../utils/api';
import type { McpServer } from '../utils/mcp';
import { mcpForRequest } from '../utils/mcp';
import { rateOrNull } from '../utils/pricing';
import { kimiCostFor,
  KIMI_API_BASE } from '../utils/kimi';
import {
  DEEPSEEK_BASE, DEEPSEEK_RESPONSES_PATH, buildDeepSeekRequest, deepSeekNormalizedOutput,
  deepSeekUsage, deepSeekError, deepSeekFunctionCalls, deepSeekCallArgs,
  deepSeekFunctionOutput, deepSeekIncompleteReason, deepSeekRoundCost,
} from '../utils/deepseek';
import { resolveTimeTier, DEEPSEEK_FLASH_PRICING } from '../utils/modelProfile';
import { canRequestNativePlanJson, HUB_PLAN_RESPONSE_SCHEMA, xaiPlanResponseFormat } from './hubPlanContract';
import { fetchWithGatewayRetry, describeProviderFailure } from '../utils/retryGateway';

// ── senders.ts (v5.5.1 — THE SEAM) ───────────────────────────────────────────
// Every provider sender used to be a closure inside App.tsx, reading whatever
// was in scope. A fix that reached one closure and not its sibling was the most
// expensive bug class in this project's history (START_HERE §0). Each sender is
// now a FACTORY taking a typed deps object: a dependency it does not name it
// cannot read, so the compiler catches what a moved closure would hide.
// Bodies are moved VERBATIM from App.tsx v5.5.0.3; behaviour is unchanged.
// App.tsx builds each with React.useMemo and the same dependency array the
// original useCallback had, so capture semantics are identical.

function projectTrace(a: SendArgs, kind: 'initial' | 'tool-continuation' = 'initial') {
  const actionId = a.actionId ?? `project-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    actionId, surface: 'projects', kind,
    budget: a.turnCeiling && a.turnCeiling > 0 ? { id: actionId, ceilingUsd: a.turnCeiling, allowUnknownPricing: !!a.execution?.config.allowUnknownCost } : undefined,
    contextExtra: a.traceContext,
  } as const;
}

function speakerTrace(a: SpeakerRunArgs, kind?: 'initial' | 'tool-continuation' | 'recovery') {
  if (!a.trace) return undefined;
  const budget = a.trace.surface !== 'hub' && a.execution?.config.allowUnknownCost && a.trace.budget ? (Array.isArray(a.trace.budget) ? a.trace.budget.map(b=>({...b,allowUnknownPricing:true})) : {...a.trace.budget,allowUnknownPricing:true}) : a.trace.budget;
  return { ...a.trace, budget, kind: kind ?? a.trace.kind ?? 'initial' } as const;
}

function productionWire(
  provider: Parameters<typeof resolveProductionRequest>[0],
  a: { execution?: {config: import('./providerExecution').ExecutionConfig}; model: string; temperature?: number; maxTokens?: number; effort?: SpeakerRunArgs['effort']; reasoningEffort?: SpeakerRunArgs['effort']; thinkingMode?: SpeakerRunArgs['thinkingMode'] },
  surface: ContractSurface,
) {
  return resolveProductionRequest(provider, a.model, {
    effort: a.effort ?? a.reasoningEffort,
    temperature: a.temperature,
    thinkingMode: a.thinkingMode,
    maxTokens: a.execution ? Math.min(a.maxTokens??executionAllowance(a.execution.config.allowance).maxAgentTokens,executionAllowance(a.execution.config.allowance).maxAgentTokens) : a.maxTokens,
    /* v6.8.2.1 Lane A — Roundtable admits each seat under a hard ceiling; send the declared allowance as a real cap. */
    surfaceAllowance: surface === 'roundtable' && (a as { trace?: { surface?: string } }).trace?.surface !== 'hub' ? ROUNDTABLE_OUTPUT_ALLOWANCE : undefined,
  }, surface);
}

/**
 * v6.6.5 §7/§11 — ONE conversion from LocAI's shared message content to Gemini
 * parts. Text stays text; an `image_url` data URI becomes `inlineData`, which is
 * the shape `generateContent` documents for inline image input. A part we do
 * not recognise is dropped rather than stringified, because `String(part)`
 * produced the literal text `[object Object]` and sent it to the model.
 */
/**
 * v6.6.6 — audio container formats Gemini documents for inline input, mapped to
 * the mime types `generateContent` expects. Verified against Google's audio
 * understanding documentation; anything not listed here is refused rather than
 * sent under a guessed type.
 */
/** v6.7 — the audio-mime table now lives in geminiContent.ts, shared by both Gemini wires. */
export { AUDIO_MIME };

export function geminiParts(content: unknown): Array<Record<string, unknown>> {
  return generateContentParts(content);
}

export interface GeminiSenderDeps {
  geminiChatConfig: GeminiChatConfig;
  runAppToolRef: React.MutableRefObject<RunAppToolFn | null>;
}

export function makeGeminiSender(deps: GeminiSenderDeps): typeof sendChatMessage {
  const { geminiChatConfig, runAppToolRef } = deps;
  return (
  async (apiKey, messages, opts, onChunk, onSearching, onDone, signal) => {
    const cfg = geminiChatConfig;
    /* ⚠️ v6.6.5 §11 — THIS SENDER USED TO THROW AWAY EVERY IMAGE.
       It built `parts: [{ text: String(m.content) }]`, so a multimodal turn was
       flattened to the stringified content — `[object Object]` for an
       image_url part — and the picture never reached Google. The model
       supported vision, the composer offered the paperclip and the turn was
       billed; only the image was missing. `makeGeminiProjectSender` below has
       converted image_url → inlineData since v5; Interact simply never did.
       Capability truth for this now lives in utils/interactCapabilities.ts. */
    const kept = messages.map((m, i) => ({ m, id: opts.turnIds?.[i] })).filter(x => x.m.role !== 'system');
    const contents = kept.map(({ m }) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: geminiParts(m.content),
    }));

    /* v6.7 — the wire is the transport authority's decision, not this sender's. Interactions streams; the
       compatibility lane (dynamic alias, capabilities Interactions lacks) settles once and `streamed` is false. */
    let searching = false;
    const chunk = (t: string) => { if (searching) { searching = false; onSearching(false); } onChunk(t); };
    const { text, grounding, codeExecution, searchSuggestions, usage, costUsd, usageReceipt, streamed } = await geminiTurn({
      key: apiKey,
      model: opts.model,
      contents: contents as never,
      temperature: opts.temperature,
      thinkingLevel: cfg.thinkingLevel,
      speed: admittedSpeed('gemini', opts.model, cfg.fast ? 'fast' : undefined),
      maxOutputTokens: opts.maxTokens,
      systemInstruction: opts.systemPrompt,
      identity: { conversationKey: opts.conversationKey, turnIds: kept.map(x => x.id), newTurnId: opts.newTurnId, newUserText: opts.newUserText },
      stream: true,
      onChunk: chunk,
      onActivity: a => { if (a.kind === 'status' && a.name === 'Tool-round ceiling reached') opts.onToolEvent?.({ id: `terminal-${Date.now()}`, tool: 'function_call', title: a.name, output: a.detail }); if (a.kind === 'search' || a.kind === 'tool-call') { searching = true; onSearching(true, a.name ?? 'Google Search'); } },
      signal,
      googleSearch: !!cfg.googleSearch, mapsGrounding: !!cfg.mapsGrounding, computerUse: !!cfg.computerUse,
      codeExecution: !!cfg.codeExecution,
      urlContext: !!cfg.urlContext,
      fileSearchStore: cfg.fileSearch ? cfg.fileSearchStore : undefined,
      maxToolRounds: opts.maxToolRounds,
      functionDeclarations: opts.appTools?.length
        ? opts.appTools.map(t => ({
          name: String(t.name),
          description: String(t.description),
          // v5.3.2.1 — sanitising moved into `generateContent`, so every Gemini
          // surface gets it rather than only this one. Passed raw on purpose.
          parameters: t.parameters,
        }))
        : undefined,
      onFunctionCall: opts.appTools?.length
        ? (name, args) => runClientTool({
          name, args, provider: 'gemini', providerLabel: 'Gemini',
          model: opts.model, run: runAppToolRef.current ?? undefined,
        })
        : undefined,
      trace: opts.trace,
    });

    /* Grounding and code execution become tool events so they render in the
       disclosure strip every other space already has, rather than in a
       Gemini-only panel nobody else's improvements ever reach. */
    const searchRan = !!(grounding?.length || searchSuggestions?.length || usage?.googleSearchQueries);
    if (searchRan) {
      opts.onToolEvent?.({
        id: `g-${Date.now()}`,
        tool: 'web_search',
        // Unchanged when citations exist. If the search ran but the response carried no citations (a streamed turn whose
        // annotations did not arrive), say so plainly — never make a grounded answer look like it skipped the web.
        title: grounding?.length
          ? `Google Search — ${grounding.length} source${grounding.length === 1 ? '' : 's'}`
          : 'Search executed · no citations returned',
        links: (grounding ?? []).map(g => g.uri).filter(Boolean) as string[],
        ...(searchSuggestions?.length ? { suggestionsHtml: searchSuggestions } : {}),
      });
    }
    for (const ce of codeExecution ?? []) {
      opts.onToolEvent?.({
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tool: 'code_interpreter',
        title: ce.status==='failed'?'Code execution failed':ce.status==='executed'?'Code execution completed':'Code execution requested',
        status: ce.status,
        code: ce.code,
        language: 'python',
        output: ce.result,
      });
    }

    if (searching) { searching = false; onSearching(false); }
    if (!streamed && text) onChunk(text);

    const inRate = opts.costPer1M?.[0] ?? 0.15;
    const outRate = opts.costPer1M?.[1] ?? 0.60;
    const inTok = usage?.inputTokens ?? 0;
    const outTok = usage?.outputTokens ?? 0;
    /* v6.7 — the Interactions lane settles from the EXACT dated rate (utils/exactPricing). A number is used as
       is; `null` means that model's price is unknown and is reported as such — never borrowed from the page's
       `costPer1M`, which is a neighbour's rate for an alias. Both lanes settle through the facade; the
       `costPer1M` branch below is reachable only if a caller bypasses it. */
    const priced = costUsd !== undefined;
    onDone({
      inputTokens: inTok,
      outputTokens: outTok,
      // Gemini reports real counts; the fallback only matters for a reply that
      // came back without usage, where an approximation beats a zero.
      cost: priced
        ? (costUsd ?? 0)
        : usage
          ? (inTok * inRate + outTok * outRate) / 1e6
          : ((text?.length ?? 0) / 4) * outRate / 1e6,
      receipt: usageReceipt,
      ...(priced && costUsd === null ? { estimated: true, missing: true } : {}),
    });
  }
  );
}

export interface ClaudeSenderDeps {
  runAppToolRef: React.MutableRefObject<RunAppToolFn | null>;
}

export function makeClaudeSender(deps: ClaudeSenderDeps): typeof sendChatMessage {
  const { runAppToolRef } = deps;
  return (
  async (apiKey, messages, opts, onChunk, onSearching, onDone, signal) => {
    const req = productionWire('anthropic', { model: opts.model, maxTokens: opts.maxTokens, effort: opts.reasoningEffort, thinkingMode: opts.thinkingMode }, 'interact');
    await sendClaudeMessage(
      apiKey, messages,
      {
        model: opts.model,
        systemPrompt: opts.systemPrompt,
        cacheIdentity: opts.cacheIdentity, cacheConversation: true, lastMessageChanges: opts.lastMessageChanges, announceOutputLimit: true, capIsDefault: opts.maxTokens == null,
        // v6.8.8.13 s2: the settings' "Tool rounds" (every turn stopped at 6 whatever it said), and one request more to write the answer.
        maxToolRounds: opts.maxToolRounds == null ? undefined : opts.maxToolRounds + 1,
        maxTokens: req.maxTokens!,
        temperature: opts.temperature,
        // Extended thinking is opt-in per turn via the session's effort
        // control; 'none' means no thinking block at all.
        /* v5.1.5 — effort and thinking travel as the two separate parameters
           they are. The budget is still computed for the OLDER models that
           only accept a fixed `budget_tokens`; the client picks which form to
           send based on what the model takes, so this caller does not have to
           know. */
        effort: opts.reasoningEffort === 'none' ? undefined : opts.reasoningEffort,
        thinkingMode: opts.thinkingMode,
        speed: admittedSpeed('anthropic', opts.model, opts.speed),
        conversationKey: opts.conversationKey,
        thinkingBudget: (() => {
          if (req.thinkingBudget > 0) return req.thinkingBudget;
          const tp = thinkingFor('anthropic', opts.model);
          if (tp.style === 'adaptive') return 0; // Adaptive models never receive an invented manual budget.
          if (tp.style === 'budget' && opts.thinkingMode !== 'off') {
            const raw = opts.reasoningEffort && opts.reasoningEffort !== 'none'
              ? thinkingBudgetFor(opts.reasoningEffort)
              : Math.max(tp.minBudget, 1024);
            return clampThinkingBudget(raw, req.maxTokens!);
          }
          return opts.reasoningEffort && opts.reasoningEffort !== 'none'
            ? clampThinkingBudget(thinkingBudgetFor(opts.reasoningEffort), req.maxTokens!)
            : 0;
        })(),
        webSearch: opts.webSearch,
        urlContext: opts.urlContext,
        codeInterpreter: opts.codeInterpreter, toolSearch: opts.toolSearch,
        computerUse: opts.computerUse,
        browserUse: opts.browserUse,
        mcpServers: opts.mcpServers,
        /* v5.1.3 — app tools in Claude chat and Code, behind an explicit
           approval. `opts.appTools` is the same allow-listed set the other
           providers get; the difference is what happens when one is
           requested.
           ⚠️ THE PROMPT LIVES INSIDE THE HANDLER, not around it. The client
           hands the request over and awaits this promise, so the turn is
           genuinely paused until you answer — the model cannot proceed on an
           assumption. A refusal is returned to the model as a tool result
           rather than thrown, so it can say what it could not do instead of
           losing the turn and the tokens already spent on it. */
        clientTools: opts.appTools as never,
        /* v5.2.2 — memory is Anthropic's own client-side tool, so it travels
           as a flag rather than a schema; the transport adds
           `{type:'memory_20250818'}` and routes the call back through
           `onClientTool` by name. */
        memory: opts.memory,
        disableParallelToolUse: opts.parallelTools === false,
        onRound: ({ round, tools }) => {
          logWork({
            kind: 'round', provider: 'claude', model: opts.model, tool: 'chain',
            title: `Round ${round} — ${tools.join(', ')}`,
            detail: 'The turn continued after the tool result rather than ending on it. '
              + 'Sequential tool use is the model chaining calls inside one reply.',
          });
        },
        /* ⚠️ v5.2.2 — THE PROMPT IS STILL INSIDE THE HANDLER; ONLY THE
           SURFACE CHANGED. The client hands the request over and awaits this
           promise, so the turn is genuinely paused until you answer — the
           model cannot proceed on an assumption. What v5.1.3 answered with
           `window.confirm` and 400 characters of raw JSON now raises the same
           `ToolProposalCard` every other provider raises, editable and
           costed. A refusal is returned to the model as a tool result rather
           than thrown, so it can say what it could not do instead of losing
           the turn and the tokens already spent on it. */
        onClientTool: (opts.appTools?.length || opts.memory || opts.computerUse || opts.browserUse)
          ? (name, args) => runClientTool({
            name, args, provider: 'anthropic', providerLabel: 'Claude',
            model: opts.model, run: runAppToolRef.current ?? undefined,
          })
          : undefined,
        onToolEvent: opts.onToolEvent,
        trace: opts.trace,
      },
      onChunk, onSearching, onDone, signal,
    );
  }
  );
}

export interface OpenAiCompatSenderFactoryDeps {
  mcpServers: McpServer[];
  /** No longer read (v6.8.5.1 #62): tool calls are held per turn. Kept so existing callers still type-check. */
  pendingToolCalls?: React.MutableRefObject<Array<{ callId: string; name: string; argsJson: string }>>;
}

export function makeOpenAiCompatSenderFactory(deps: OpenAiCompatSenderFactoryDeps) {
  const { mcpServers } = deps;
  return (
  (key: string, apiBase: string) => async (a: SendArgs) => {
    // v4.3.5: price the turn so Projects meter like Chat.
    const transportProvider = compatProvider(apiBase);
    const costPer1M: [number, number] | null = (() => {
      if (transportProvider === 'kimi') return kimiCostFor(a.model);
      if (transportProvider === 'xai') {
        const m = CHAT_MODELS.find(x => x.id === a.model);
        return m ? [m.inputPricePerM, m.outputPricePerM] : null;
      }
      return rateOrNull(transportProvider === 'openai' ? 'gpt' : transportProvider, a.model);
    })();
    const providerKey = transportProvider;
    const req = productionWire(providerKey, a, 'projects');
    const tools = hostedToolOptions(providerKey, a.model, a as ToolSwitches, 'projects');
    if (await executeBinding(a.execution, { provider: providerKey, model: a.model, key, surface: 'projects', actionId: projectTrace(a).actionId, budget: projectTrace(a).budget, system: a.system, messages: a.messages, signal: a.signal, onChunk: a.onChunk, onStatus: (a as { onNotice?: (status: string) => void }).onNotice, onReceipt: u => a.onUsage?.({ inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0, cost: u.usd ?? 0, receipt: u }) })) return;
    let responseId = '';
    /** v6.8.5.1 #62 — this turn's tool calls only; never shared with another turn or surface. */
    const turnCalls: Array<{ callId: string; name: string; argsJson: string }> = [];
    await sendChatMessage(
      key,
      a.messages,
      {
        model: a.model,
        systemPrompt: a.system,
        cacheIdentity: a.identity?.conversationKey,
        /* v5.3.2.2 — Projects' rail supplies effort now. Kimi keeps its floor
           because K3 has no 'none' rung; everyone else takes what the rail
           resolved for the model, and falls back only when there is no rail. */
        reasoningEffort: a.reasoningEffort ?? req.effort ?? (transportProvider === 'kimi' ? 'high' : undefined),
        supportsReasoning: transportProvider === 'kimi',
        /* v6.5.1 — temperature and output cap come from the shared contract.
           Surfaces no longer own a hidden 4096 default. */
        temperature: req.temperature,
        maxTokens: req.maxTokens,
        webSearch: false, ...tools,
        codeInterpreter: !!tools.codeInterpreter || !!(a.execution && providerKey === 'xai'),
        executionAllowance:a.execution && providerKey==='xai'?executionAllowance(a.execution.config.allowance):undefined,
        allowUnknownExecution:!!a.execution?.config.allowUnknownCost,
      nativeMaxTurns: a.execution && providerKey === 'xai' ? Math.min(executionAllowance(a.execution.config.allowance).maxToolRounds,executionAllowance(a.execution.config.allowance).maxToolCalls,executionAllowance(a.execution.config.allowance).maxSearchQueries) : undefined,
        apiBase: apiBase || undefined,
        // v4.7 — mcpForRequest drops disabled servers AND unsupported
        // providers, so this is safe to pass unconditionally. Kimi's base
        // resolves to no servers rather than a 400.
        mcpServers: mcpForRequest(
          providerKey,
          mcpServers,
        ),
        appTools: a.fileTools as never,
        onClientTool: a.onFileTool,
        maxToolRounds: a.toolRounds ?? 4,
        /* ⚠️ v5.4.1.2 — COLLECT EVERY CALL. A single ref held one, so a model
           issuing parallel calls overwrote it and only the last survived. The
           provider then rejected the continuation for the ones with no answer:
           "No tool output found for function call …", on a turn already paid
           for. `toolLoop` was fixed for this in v5.4.1.1 and this third
           transport — the one GPT and Kimi Projects use — was missed. */
        onToolCall: (c) => { turnCalls.push(c); },
        onResponseId: (id) => { if (id) responseId = id; },
        onToolEvent: a.onToolEvent,
        costPer1M,
        trace: projectTrace(a),
      },
      a.onChunk,
      () => { /* searching indicator is page-local in Projects */ },
      (u) => { a.onUsage?.(u); },
      a.signal,
      a.onImage,
    );

    // v4.8 — the read loop. Same bounded shape as the Roundtable's: index
    // mode hands the model a file LIST, so without this it would see names
    // and never contents. Read-only here — Projects has no builder role and
    // no write log, and a model silently rewriting an uploaded document with
    // no record is not something to add casually.
    // v5.2.8.2 — if the first hop was Responses, hop 2 MUST stay there with
    // previous_response_id. Replaying the transcript on Completions is how
    // GPT Projects 400'd after a file read (same class as Chat hop 2).
    if (!a.fileTools?.length || !a.onFileTool) return;
    /* ⚠️ v5.5.0.1 — THE RAIL'S NUMBER, NOT A CONSTANT. This was hardcoded to
       4, so a model hit a "file read budget" the user could neither see nor
       change — reported, reasonably, as a bug. It now comes from the Projects
       rail, and the message a model gets names the control that governs it. */
    const MAX_READ_ROUNDS = Math.max(1, (a as { toolRounds?: number }).toolRounds ?? 4);
    for (let round = 0; round < MAX_READ_ROUNDS; round++) {
      const calls = turnCalls.splice(0);
      if (!calls.length || a.signal.aborted) break;
      const last = round === MAX_READ_ROUNDS - 1;
      /* Every call gets an output, errors included — an error is an answer the
         model can act on, a missing one kills the turn. */
      const answered: Array<{ callId: string; name: string; output: string; screenshot?: string }> = [];
      for (const c of calls) {
        let parsed: Record<string, unknown> = {};
        try { parsed = JSON.parse(c.argsJson || '{}') as Record<string, unknown>; } catch { /* empty */ }
        let out: string;
        try {
          out = await a.onFileTool(c.name, parsed);
        } catch (e) {
          out = `The tool failed: ${e instanceof Error ? e.message : String(e)}`;
        }
        if (last && !out.startsWith('data:image')) out += `\n\n[Tool-round budget for this turn is used up (${MAX_READ_ROUNDS}). `
          + 'Answer with what you have; the user can raise Tool rounds in the settings rail.]';
        answered.push({ callId: c.callId, name: c.name, output: out || '(no output)', ...(isHitlComputer(c.name) && out.startsWith('data:image') ? { screenshot: out } : {}) });
      }
      const continuing = !!responseId;
      await sendChatMessage(
        key,
        continuing ? [] : [
          ...a.messages,
          { role: 'assistant', content: `[read ${answered.map(x => x.name).join(', ')}]` },
          {
            role: 'user',
            content: answered.map(x => `Result of ${x.name}:\n${x.output}`).join('\n\n'),
          },
        ],
        {
          model: a.model,
          systemPrompt: a.system,
        cacheIdentity: a.identity?.conversationKey,
          /* v5.3.2.2 — Projects' rail supplies effort now. Kimi keeps its floor
           because K3 has no 'none' rung; everyone else takes what the rail
           resolved for the model, and falls back only when there is no rail. */
        reasoningEffort: a.reasoningEffort ?? (transportProvider === 'kimi' ? 'high' : undefined),
          supportsReasoning: transportProvider === 'kimi',
          temperature: req.temperature,
          maxTokens: req.maxTokens,
          /* v6.8.8.13 s2 (Gate B): the same switches as the first request, as in Interact. A continuation sends its own tools, so without
             them a computer action could never be followed by a second one. */
          webSearch: false, ...(last ? lastRequestTools(providerKey, tools) : tools),
          apiBase: apiBase || undefined,
          appTools: last ? undefined : (a.fileTools as never),
          onClientTool: a.onFileTool,
          maxToolRounds: Math.max(0, MAX_READ_ROUNDS - round - 1),
          onToolCall: (c) => { turnCalls.push(c); },
          onResponseId: (id) => { if (id) responseId = id; },
          previousResponseId: continuing ? responseId : undefined,
          toolResults: continuing ? answered : undefined,
          costPer1M,
          executionAllowance:a.execution&&providerKey==='xai'?executionAllowance(a.execution.config.allowance):undefined,
          allowUnknownExecution:!!a.execution?.config.allowUnknownCost,
          nativeMaxTurns:a.execution&&providerKey==='xai'?Math.min(executionAllowance(a.execution.config.allowance).maxToolRounds,executionAllowance(a.execution.config.allowance).maxToolCalls,executionAllowance(a.execution.config.allowance).maxSearchQueries):undefined,
          trace: projectTrace(a, 'tool-continuation'),
        },
        a.onChunk,
        () => { /* page-local */ },
        (u) => { a.onUsage?.(u); },
        a.signal,
      );
    }
    for (const c of turnCalls.splice(0)) a.onToolEvent?.({ id: c.callId, tool: 'function_call', title: `${c.name} unavailable (tool ceiling)`, status: 'unavailable' });
  }
  );
}

export interface RunRoundtableSpeakerDeps {
  apiKey: string;
  deepseekKey: string;
  zaiKey: string;
  alibabaKey: string;
  alibabaApiBase: string;
  claudeKey: string;
  geminiKey: string;
  kimiKey: string;
  mcpServers: McpServer[];
  openaiKey: string;
  /** No longer read (v6.8.5.1 #62): a shared ref let one seat's leftover call reach the next seat. Calls are held
   *  per turn; kept so existing callers still type-check. */
  pendingToolCalls?: React.MutableRefObject<Array<{ callId: string; name: string; argsJson: string }>>;
  xaiPriceFor: (id: string) => [number, number] | null;
  /** Deterministic fixture seams; production uses the real senders. */
  sendCompatible?: typeof sendChatMessage;
  sendDeepSeek?: typeof sendChatMessage;
}

export interface RoundtableTransportRoute {
  speaker: Speaker;
  provider: 'xai' | 'openai' | 'gemini' | 'kimi' | 'anthropic' | 'deepseek' | 'zai' | 'alibaba';
  wire: 'responses' | 'chat-completions' | 'deepseek-responses' | 'gemini' | 'anthropic';
  key: string;
  apiBase?: string;
}

/**
 * One exhaustive routing answer shared by Roundtable and Hub.
 * No default branch exists: adding a Speaker cannot silently inherit Kimi/xAI.
 */
export function roundtableTransportFor(speaker: Speaker, deps: Pick<RunRoundtableSpeakerDeps,
  'apiKey' | 'openaiKey' | 'geminiKey' | 'kimiKey' | 'claudeKey' |
  'deepseekKey' | 'zaiKey' | 'alibabaKey' | 'alibabaApiBase'>, model?:string): RoundtableTransportRoute {
  switch (speaker) {
    case 'xai': return { speaker, provider: 'xai', wire: 'chat-completions', key: deps.apiKey };
    case 'gpt': return { speaker, provider: 'openai', wire: 'chat-completions', key: deps.openaiKey, apiBase: '/openai' };
    case 'gemini': return { speaker, provider: 'gemini', wire: 'gemini', key: deps.geminiKey, apiBase: '/gemini' };
    case 'kimi': return { speaker, provider: 'kimi', wire: 'chat-completions', key: deps.kimiKey, apiBase: KIMI_API_BASE };
    case 'anthropic': return { speaker, provider: 'anthropic', wire: 'anthropic', key: deps.claudeKey, apiBase: '/anthropic' };
    case 'deepseek': return { speaker, provider: 'deepseek', wire: 'deepseek-responses', key: deps.deepseekKey, apiBase: DEEPSEEK_BASE };
    case 'zai': return { speaker, provider: 'zai', wire: 'chat-completions', key: deps.zaiKey, apiBase: '/zai/api/paas/v4' };
    case 'alibaba': return { speaker, provider: 'alibaba', wire: qwenUsesResponses(model??'')?'responses':'chat-completions', key: deps.alibabaKey, apiBase: deps.alibabaApiBase };
  }
}

export function makeRunRoundtableSpeaker(deps: RunRoundtableSpeakerDeps) {
  const { claudeKey, geminiKey, mcpServers, xaiPriceFor } = deps;
  const sendCompatible = deps.sendCompatible ?? sendChatMessage;
  const sendDeepSeek = deps.sendDeepSeek ?? makeDeepSeekSender();
  return (
async (a: SpeakerRunArgs) => {
  const req = productionWire(registryKeyFor(a.speaker), a, 'roundtable');
  /* v6.8.8.13 s2 (Gate B): the switches this seat shows, as the registry names them. A Hub role comes through here too: its
     toolbox is drawn from the same list (hubToolPolicy.ts). */
  const tools = hostedToolOptions(registryKeyFor(a.speaker), a.model, a.tools as ToolSwitches | undefined, a.trace?.surface === 'hub' ? 'hub' : 'roundtable');
  const executionRoute = roundtableTransportFor(a.speaker, deps, a.model);
  if (await executeBinding(a.execution, { provider: registryKeyFor(a.speaker), model: a.model, key: executionRoute.key, surface: a.trace?.surface === 'hub' ? 'hub' : 'roundtable', actionId: a.trace?.actionId ?? a.identity?.conversationKey ?? 'roundtable', budget: a.trace?.budget, system: a.system, messages: a.messages, signal: a.signal, onChunk: a.onChunk, onStatus: (a as { onNotice?: (status: string) => void }).onNotice, onReceipt: u => { a.onCost(u.usd ?? 0, u); a.onUsage?.({ inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0 }); } })) return;
  const finish = (reason?: string, cap?: number) => { if (reason) a.onFinishReason?.(reason, cap); };
  /* C3 (v5.1.2) — Claude runs on its OWN transport, not the OpenAI-compatible
     sender the other three share. Anthropic does not speak that dialect (see
     utils/anthropic.ts), so routing it through `makeOpenAiCompatSender` would
     have produced a 400 on the first turn.
     max_tokens is required by Anthropic and comes from the shared model
     contract — including a raise above thinking.budget_tokens for Haiku. */
  if (a.speaker === 'anthropic') {
    await sendClaudeMessage(
      claudeKey,
      a.messages.map(m => ({ role: m.role, content: m.content })),
      {
        model: a.model,
        systemPrompt: a.system,
        cacheIdentity: a.identity?.conversationKey ? `${a.identity.conversationKey}:${a.speaker}` : undefined,
        /* v5.2.2 — from the seat, with the old constants as the fallback, so
           a roundtable saved before the rail existed runs identically. The
           comment above still holds for the DEFAULT: no thinking budget
           unless the seat asks for one, because private reasoning raises the
           cost of every round without changing what the table hears. */
        cacheConversation: a.trace?.surface === 'roundtable' && !!a.identity?.conversationKey, capIsDefault: a.capIsDefault,
        maxTokens: req.maxTokens ?? 8192,
        temperature: req.temperature,
        effort: req.effort && req.effort !== 'none' ? req.effort : undefined,
        speed: a.speed,
        thinkingMode: req.thinkingMode === 'budget' ? 'budget' : req.thinkingMode,
      conversationKey: a.identity?.conversationKey,
      onNotice: (a as { onNotice?: (t: string) => void }).onNotice,
        thinkingBudget: req.thinkingBudget,
        onFinishReason: finish,
        webSearch: tools.webSearch, urlContext: tools.urlContext, codeInterpreter: tools.codeInterpreter, toolSearch: tools.toolSearch,
        mcpServers: mcpForRequest('anthropic', mcpServers),
        /* v5.1.3 — Claude can read the project files and hold the BUILDER
           seat now. v5.1.2 shipped this arm without them, so Claude could
           talk at the table but not see anything on it — an omission Ty
           found by asking, not by hitting it.
           No approval prompt on this path, deliberately and consistently:
           the Roundtable's file tools are gated by ROLE (`fileToolsFor`
           hands write access only to the builder) and every call is visible
           in the transcript, which is the review mechanism the other four
           speakers already run under. Adding a modal here and nowhere else
           would make Claude the only speaker that stops the room. */
        clientTools: a.fileTools as never,
        onClientTool: a.onFileTool,
        onToolEvent: a.onToolEvent,
        maxToolRounds: a.maxToolRounds,
        trace: speakerTrace(a),
      },
      a.onChunk,
      () => { /* the roundtable has no per-speaker busy label */ },
      (u) => { a.onCost?.(u.cost, u.receipt); a.onUsage?.({ inputTokens: u.inputTokens, outputTokens: u.outputTokens }); },
      a.signal,
    );
    return;
  }
  if (a.speaker === 'gemini') {
    // Gemini rejects consecutive turns with the same role. Merge those runs
    // without silently truncating the transcript selected by the workspace.
    // v6.1's hidden 12-message trim made “Full” not actually full.
    /* ── v6.6.6 §Audio — the WORKER path carries structured parts ───────────
       This branch built `parts: [{ text: m.content }]`, so a worker turn was
       text and only text: an audio clip attached to a Hub job could never have
       reached Google, exactly as Interact's image parts could not before
       v6.6.5. It now runs through the same `geminiParts` translator, which is
       the one place the shared content shape becomes native Gemini parts.

       The same-role merge is preserved — Gemini rejects consecutive same-role
       turns — but merges PART LISTS rather than concatenating strings, so a
       merge can no longer discard an image or an audio clip. */
    const merged: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];
    for (const m of a.messages) {
      const role = m.role === 'assistant' ? 'model' : 'user';
      const parts = geminiParts(m.content);
      const last = merged[merged.length - 1];
      if (last && last.role === role) {
        const tail = last.parts[last.parts.length - 1] as { text?: string };
        const head = parts[0] as { text?: string };
        /* Text meeting text still merges into one part, as it always did. */
        if (typeof tail?.text === 'string' && typeof head?.text === 'string') {
          tail.text += `\n\n${head.text}`;
          last.parts.push(...parts.slice(1));
        } else {
          last.parts.push(...parts);
        }
      } else merged.push({ role, parts });
    }
    const { text, usage, finishReason, grounding, codeExecution, searchSuggestions, costUsd, usageReceipt, streamed } = await geminiTurn({
      key: geminiKey,
      model: a.model || 'gemini-3.8-flash',
      /* v6.7 — a Roundtable seat / Hub role may carry a thinking level the owner chose; the transport gate keeps
         it only where Google lists it for THIS exact model. Streams over Interactions; onChunk is incremental. */
      thinkingLevel: a.effort,
      speed: admittedSpeed('gemini', a.model, a.speed),
      // Roundtable and resumable Hub workers pass stable local continuation identities.
      identity: a.identity ?? (a.trace?.surface?.startsWith('hub') ? { singleShot: true } : undefined),
      stream: true,
      onChunk: a.onChunk,
      responseMimeType: (a.planningJson || a.protocolJson) && a.trace?.kind === 'planning' && canRequestNativePlanJson('gemini', a.model) ? 'application/json' : undefined,
      responseJsonSchema: a.planningJson && a.trace?.kind === 'planning' && canRequestNativePlanJson('gemini', a.model) ? HUB_PLAN_RESPONSE_SCHEMA : undefined,
      contents: merged as never,
      systemInstruction: a.system,
      signal: a.signal,
      /* v5.2.2 — Gemini takes both of these and was being sent neither, so
         its seat ran at whatever the API's defaults were while every other
         seat ran at a value this app had chosen. No effort parameter here:
         this client has none to send, and the rail says so rather than
         offering a rung that stops at the sender. */
      temperature: a.temperature,
      maxOutputTokens: req.maxTokens,
      googleSearch: !!tools.webSearch, mapsGrounding: !!tools.mapsGrounding, fileSearchStore: tools.fileSearch ? tools.vectorStoreIds : undefined,
      codeExecution: !!tools.codeInterpreter, urlContext: !!tools.urlContext,
      functionDeclarations: a.fileTools as never,
      onFunctionCall: a.onFileTool,
      maxToolRounds: a.maxToolRounds, toolStepOutputTokens: a.toolStepOutputTokens,
      trace: speakerTrace(a),
    });
    finish(finishReason);
    if (grounding?.length || searchSuggestions?.length || usage?.googleSearchQueries) a.onToolEvent?.({ id: `gemini-web-${crypto.randomUUID()}`, tool: 'web_search', title: grounding?.length ? `Google Search executed · ${grounding.length} sources` : 'Search executed · no citations returned', links: (grounding ?? []).map(g => g.uri).filter(Boolean) as string[], ...(searchSuggestions?.length ? { suggestionsHtml: searchSuggestions } : {}) });
    for (const [i, event] of (codeExecution ?? []).entries()) a.onToolEvent?.({ id: `gemini-code-${Date.now()}-${i}`, tool: 'code_interpreter', title: event.status==='failed'?'Code execution failed':event.status==='executed'?'Code executed by provider':'Code execution requested', status:event.status, code: event.code, output: event.result });
    if (!streamed) a.onChunk(text);
    if (usage) {
      /* v6.7 — settled from the exact dated rate on BOTH lanes; `null` (unknown, e.g. a rolling alias) reports no
         spend rather than a neighbouring model's rate. The old `rateOrNull` family lookup is gone from this path. */
      const cost = costUsd ?? 0;
      a.onUsage?.(usage);
      if (cost > 0 || usageReceipt) a.onCost(cost, usageReceipt);
    }
    return;
  }
  const route = roundtableTransportFor(a.speaker, deps, a.model);
  if (route.wire === 'deepseek-responses') {
    await sendDeepSeek(
      route.key,
      a.messages,
      {
        model: a.model,
        systemPrompt: a.system,
        cacheIdentity: a.identity?.conversationKey ? `${a.identity.conversationKey}:${a.speaker}` : undefined,
        temperature: a.temperature ?? 1,
        maxTokens: req.maxTokens,
        webSearch: false, ...tools,
        reasoningEffort: a.effort ?? 'high',
        appTools: a.fileTools as never,
        onClientTool: a.onFileTool,
        maxToolRounds: a.maxToolRounds ?? 6,
        onToolEvent: ev => a.onToolEvent?.(ev),
        costPer1M: rateOrNull('deepseek', a.model),
        trace: speakerTrace(a),
      },
      a.onChunk,
      () => { /* status is shown in Roundtable UI */ },
      (u) => { if (u.cost > 0 || u.receipt) a.onCost(u.cost, u.receipt); a.onUsage?.({ inputTokens: u.inputTokens, outputTokens: u.outputTokens }); finish((u as { finishReason?: string }).finishReason); },
      a.signal,
    );
    return;
  }
  const key = route.key;
  const base = route.apiBase;
  const providerKey = route.provider;
  /* v6.1.1 — the id of the response that asked for the tools, so the
     continuation answers THAT response instead of replaying a fake transcript. */
  let responseId = '';
  /** v6.8.5.1 #62 — this turn's tool calls only; never shared with another seat or surface. */
  const turnCalls: Array<{ callId: string; name: string; argsJson: string }> = [];
  await sendCompatible(
    key,
    a.messages,
    {
      // Same constraint as the projects sender above.
      model: a.model,
      systemPrompt: a.system,
        cacheIdentity: a.identity?.conversationKey ? `${a.identity.conversationKey}:${a.speaker}` : undefined,
      /* v5.2.2 — the seat decides. Kimi's `'high'` was the only effort in the
         roundtable and it was hardcoded here; it is now Kimi's DEFAULT in
         SEAT_DEFAULTS, which is the same value arriving from a place the user
         can see and change. */
      reasoningEffort: a.effort,
      speed: admittedSpeed(providerKey, a.model, a.speed),
      supportsReasoning: a.speaker === 'kimi' || !!a.effort,
      /* v5.0.8 — same values as before (xAI 0.8, everyone else 1), now
         routed through the registry so a model constraint like K3's can
         never be missed here. The old branch was correct by coincidence. */
      temperature: resolveTemperature(
        // Gemini never reaches this path — it has its own sender — which
        // TypeScript proves by narrowing `a.speaker` here. Three arms only.
        providerKey,
        a.model,
        a.temperature ?? (a.speaker === 'xai' ? 0.8 : 1),
      ),
      maxTokens: req.maxTokens,
      planResponseFormat: a.planningJson && a.trace?.kind === 'planning' && providerKey === 'xai' ? xaiPlanResponseFormat(a.model) : undefined,
      mcpServers: mcpForRequest(providerKey, mcpServers),
      // v4.7 — custom file functions, already role-gated by the workspace.
      // Gemini is excluded upstream: combining built-in tools with custom
      // functions there is Gemini-3-only, still Preview, and needs an
      // encrypted `signature` round-trip we do not implement (research
      // addendum, 15 Aug). Better absent than half-working.
      appTools: a.fileTools as never,
        onClientTool: a.onFileTool,
        maxToolRounds: a.maxToolRounds ?? 6,
      onToolCall: (c) => { turnCalls.push(c); },
      onToolEvent: ev => a.onToolEvent?.(ev),
      onResponseId: (id: string) => { if (id) responseId = id; },
      // v4.3.5.1: per-speaker tools from Roundtable panel
      webSearch: false, ...tools,
      codeInterpreter: !!tools.codeInterpreter || !!(a.execution && providerKey === 'xai'),
      executionAllowance:a.execution && providerKey==='xai'?executionAllowance(a.execution.config.allowance):undefined,
        allowUnknownExecution:!!a.execution?.config.allowUnknownCost,
      nativeMaxTurns: a.execution && providerKey === 'xai' ? Math.min(executionAllowance(a.execution.config.allowance).maxToolRounds,executionAllowance(a.execution.config.allowance).maxToolCalls,executionAllowance(a.execution.config.allowance).maxSearchQueries) : undefined,
      apiBase: base,
      // v6.1.2 — one resolver; xaiPriceFor stays as the caller's override.
      costPer1M: a.speaker === 'xai' ? (xaiPriceFor(a.model) ?? rateOrNull('xai', a.model)) : rateOrNull(a.speaker, a.model),
      trace: speakerTrace(a),
      usageEstimate: a.usageEstimate,
      onFinishReason: finish,
    },
    a.onChunk,
    () => { /* status is shown in Roundtable UI */ },
    (u) => { a.onCost(u.cost, u.receipt); a.onUsage?.({ inputTokens: u.inputTokens, outputTokens: u.outputTokens }); },
    a.signal,
  );

  /* ── the file-tool loop ────────────────────────────────────────────────────
     v6.1.1 — REBUILT ON THE PROJECTS SHAPE, and this was the fourth copy of a
     bug the handoff already names twice (A3, "count the call sites").

     What was wrong, all in one loop:
       · ONE SLOT. `pendingToolCall.current = c` kept the LAST call of a turn.
         A seat that asked for two files got one answer and the provider was
         handed a continuation with a call it never saw answered.
       · A STATELESS REPLAY. The continuation faked the result as a new user
         message (`[called read_file]` / `Result of …`) instead of returning
         tool outputs against the response that asked for them. On Responses
         that is a different conversation: the seat's leading sentence ("I'll
         read this now") had already been billed and committed, and if the
         replay was rejected or came back empty the table moved on — which is
         exactly what Ty saw on Grok and Kimi, and why Claude (whose arm speaks
         the real protocol) was the only seat that finished its thought.
       · TOOLS DROPPED ON THE LAST ROUND, so the final continuation could not
         answer a call it had already made.
     Now: accumulate every call, answer every id, continue with
     previous_response_id + toolResults when the transport gave us one, and
     keep the tools attached. Identical to makeOpenAiCompatSender because it is
     the same problem. */
  if (!a.fileTools?.length || !a.onFileTool) return;

  const MAX_TOOL_ROUNDS = Math.max(1, a.maxToolRounds ?? 6);
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const calls = turnCalls.splice(0);
    if (!calls.length || a.signal.aborted) break;
    const last = round === MAX_TOOL_ROUNDS - 1;

    /* Every call gets an output, errors included (A5). A missing one is a dead
       turn the seat still paid for. */
    const answered: Array<{ callId: string; name: string; output: string }> = [];
    for (const c of calls) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(c.argsJson || '{}') as Record<string, unknown>; } catch { /* empty */ }
      let out: string;
      try {
        out = await a.onFileTool(c.name, args);
      } catch (e) {
        out = `The tool failed: ${e instanceof Error ? e.message : String(e)}`;
      }
      if (last) {
        out += '\n\n[That was the last file operation available this turn. '
          + 'Finish your reply with what you have.]';
      }
      answered.push({ callId: c.callId, name: c.name, output: out || '(no output)' });
    }

    const continuing = !!responseId;
    await sendCompatible(
      key,
      continuing ? [] : [
        ...a.messages,
        { role: 'assistant', content: `[called ${answered.map(x => x.name).join(', ')}]` },
        { role: 'user', content: answered.map(x => `Result of ${x.name}:\n${x.output}`).join('\n\n') },
      ],
      {
        model: a.model,
        systemPrompt: a.system,
        cacheIdentity: a.identity?.conversationKey ? `${a.identity.conversationKey}:${a.speaker}` : undefined,
        temperature: resolveTemperature(
          providerKey,
          a.model,
          a.speaker === 'xai' ? 0.8 : 1,
        ),
        maxTokens: req.maxTokens,
        speed: admittedSpeed(providerKey, a.model, a.speed),
        apiBase: base,
        planResponseFormat: a.planningJson && a.trace?.kind === 'planning' && providerKey === 'xai' ? xaiPlanResponseFormat(a.model) : undefined,
        // Hosted tools stay OFF on continuations: the model already has the
        // search or code result it asked for, and re-offering them invites a
        // second round of billing for the same question. FILE tools stay ON —
        // dropping them mid-turn is how a seat lost the ability to finish.
        webSearch: false,
        appTools: a.fileTools as never,
        onClientTool: a.onFileTool,
        maxToolRounds: a.maxToolRounds ?? 6,
        onToolCall: (c) => { turnCalls.push(c); },
        onResponseId: (id: string) => { if (id) responseId = id; },
        previousResponseId: continuing ? responseId : undefined,
        toolResults: continuing ? answered : undefined,
        costPer1M: a.speaker === 'xai' ? (xaiPriceFor(a.model) ?? rateOrNull('xai', a.model)) : rateOrNull(a.speaker, a.model),
        executionAllowance:a.execution&&providerKey==='xai'?executionAllowance(a.execution.config.allowance):undefined,
        allowUnknownExecution:!!a.execution?.config.allowUnknownCost,
        nativeMaxTurns:a.execution&&providerKey==='xai'?Math.min(executionAllowance(a.execution.config.allowance).maxToolRounds,executionAllowance(a.execution.config.allowance).maxToolCalls,executionAllowance(a.execution.config.allowance).maxSearchQueries):undefined,
        trace: speakerTrace(a, 'tool-continuation'),
        usageEstimate: a.usageEstimate,
        /* v6.8.5.1 #62 — the hop that writes the answer reports how it stopped; a continuation cut off at its output cap
           was read as finished because only the first hop reported a reason. */
        onFinishReason: finish,
      },
      a.onChunk,
      () => { /* status is shown in Roundtable UI */ },
      (u) => { a.onCost(u.cost, u.receipt); a.onUsage?.({ inputTokens: u.inputTokens, outputTokens: u.outputTokens }); },
      a.signal,
    );
  }
  /* v6.8.5.1 #62 — file tools stay attached on the last continuation, so a seat may ask again past its ceiling. That
     call is shown as unavailable and dropped here; before, it stayed in a ref shared with every seat and surface, and
     the next Responses seat answered it under its own previous_response_id ("No tool call found for function call
     output with call_id=…"). */
  for (const c of turnCalls.splice(0)) a.onToolEvent?.({ id: c.callId, tool: 'function_call', title: `${c.name} unavailable (tool ceiling)`, status: 'unavailable' });
}
  );
}

export interface ClaudeProjectSenderDeps {
  claudeKey: string;
  mcpServers: McpServer[];
}

export function makeClaudeProjectSender(deps: ClaudeProjectSenderDeps) {
  const { claudeKey, mcpServers } = deps;
  return (
async (a: SendArgs) => {
  const req = productionWire('anthropic', a, 'projects');
  const tools = hostedToolOptions('anthropic', a.model, a as ToolSwitches, 'projects');
  if (await executeBinding(a.execution, { provider: 'anthropic', model: a.model, key: claudeKey, surface: 'projects', actionId: projectTrace(a).actionId, budget: projectTrace(a).budget, system: a.system, messages: a.messages, signal: a.signal, onChunk: a.onChunk, onStatus: (a as { onNotice?: (status: string) => void }).onNotice, onReceipt: u => a.onUsage?.({ inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0, cost: u.usd ?? 0, receipt: u }) })) return;
  await sendClaudeMessage(
    claudeKey,
    a.messages.map(m => ({ role: m.role, content: m.content })),
    {
      model: a.model,
      systemPrompt: a.system,
        cacheIdentity: a.identity?.conversationKey,
        cacheConversation: true, announceOutputLimit: true, capIsDefault: a.capIsDefault ?? a.maxTokens == null,
      maxTokens: req.maxTokens!,
      temperature: req.temperature,
      /* v6.8.8.13 s2 (Gate B): the rail's effort. It was resolved above and never handed on, so every project ran at the model's default. */
      effort: req.effort && req.effort !== 'none' ? req.effort : undefined,
      thinkingMode: req.thinkingMode === 'budget' ? 'budget' : req.thinkingMode,
      conversationKey: a.identity?.conversationKey,
      onNotice: (a as { onNotice?: (t: string) => void }).onNotice,
      thinkingBudget: req.thinkingBudget,
      /* v5.3.2.2 — Projects shows its rounds too. The transport has reported
         them since v5.2.2 and only the chat caller was listening, so a project
         turn that chained three tool calls read as one stray call. */
      onRound: ({ round, tools }: { round: number; tools: string[] }) => {
        logWork({
          kind: 'round', provider: 'anthropic', model: a.model, tool: 'chain',
          title: `Round ${round} — ${tools.join(', ')}`,
          detail: 'The turn continued after the tool result rather than ending on it.',
        });
      },
      webSearch: tools.webSearch, urlContext: tools.urlContext, codeInterpreter: tools.codeInterpreter, toolSearch: tools.toolSearch,
      computerUse: tools.computerUse, browserUse: tools.browserUse,
      mcpServers: mcpForRequest('anthropic', mcpServers),
      /* ⚠️ v5.3.2 — THE CUSTOM-FUNCTION CHANNEL, WHICH THIS SENDER NEVER HAD.
         v5.3.1 gave ProjectWorkspace the app tools and passed `onRunAppTool`
         to all five mounts, and Claude Projects still answered "I can't
         generate images directly" — because the tools leave the workspace on
         `fileTools`/`onFileTool` and THIS FUNCTION read neither. The
         OpenAI-compatible project senders have handled them since v4.8; the
         Anthropic one was written before that and never caught up, which is
         also why `read_file` has never worked in a Claude project.
         The transport needed nothing: `sendClaudeMessage` has run an awaiting
         client-tool loop since v5.2.2. This is a caller that was not wired. */
      clientTools: a.fileTools as never,
      onClientTool: a.onFileTool,
      onToolEvent: a.onToolEvent,
      maxToolRounds: a.toolRounds == null ? undefined : a.toolRounds + 1,   // the rounds he set, then the answer
      trace: projectTrace(a),
    },
    a.onChunk,
    () => { /* Projects has no busy-tool label */ },
    (u) => a.onUsage?.(u),
    a.signal,
  );
}
  );
}

export interface GeminiProjectSenderDeps {
  geminiKey: string;
}

export function makeGeminiProjectSender(deps: GeminiProjectSenderDeps) {
  const { geminiKey } = deps;
  return (
async (a: SendArgs) => {
  const req = productionWire('gemini', a, 'projects');
  const tools = hostedToolOptions('gemini', a.model, a as ToolSwitches, 'projects');
  if (await executeBinding(a.execution, { provider: 'gemini', model: a.model, key: geminiKey, surface: 'projects', actionId: projectTrace(a).actionId, budget: projectTrace(a).budget, system: a.system, messages: a.messages, signal: a.signal, onChunk: a.onChunk, onStatus: (a as { onNotice?: (status: string) => void }).onNotice, onReceipt: u => a.onUsage?.({ inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0, cost: u.usd ?? 0, receipt: u }) })) return;
  const { text, usage, costUsd, usageReceipt, streamed, grounding, codeExecution, searchSuggestions } = await geminiTurn({
    key: geminiKey,
    model: a.model,
    /* v6.7 — a project seat may carry a thinking level the owner chose; the transport gate keeps it only where
       Google lists it for THIS exact model. Streams over Interactions; the compat lane settles once. */
    thinkingLevel: a.reasoningEffort,
    identity: a.identity,
    stream: true,
    onChunk: a.onChunk,
    // v3.9.6: a turn carrying an image arrives as an OpenAI-style parts
    // array. Gemini's shape is different, so translate here rather than
    // making every caller know both.
    contents: a.messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: typeof m.content === 'string'
        ? [{ text: m.content }]
        : m.content.map(part => {
          const uri = part.image_url?.url ?? '';
          const match = uri.match(/^data:([^;]+);base64,(.*)$/);
          return match
            ? { inlineData: { mimeType: match[1], data: match[2] } }
            : { text: part.text ?? '' };
        }),
    })) as never,
    systemInstruction: a.system || undefined,
    signal: a.signal,
    // v4.3.4: project Settings rail
    googleSearch: !!tools.webSearch, mapsGrounding: !!tools.mapsGrounding, fileSearchStore: tools.fileSearch ? tools.vectorStoreIds : undefined, computerUse: !!tools.computerUse,
    codeExecution: !!tools.codeInterpreter, urlContext: !!tools.urlContext,
    /* v5.0.6 — Gemini honours the rail too. Wiring a control for three
       providers and silently ignoring it for the fourth is exactly the
       "lying control" the Compare model picker was. */
    temperature: req.temperature,
    maxOutputTokens: req.maxTokens,
    /* v5.3.2 — same omission as the Anthropic project sender, found by the
       same check: the tools leave the workspace on fileTools/onFileTool and
       this never read them, so a Gemini project could not read its own files
       or use this app's tools. `generateContent` has taken function
       declarations since v5.2.3. */
    functionDeclarations: a.fileTools as never,
    onFunctionCall: a.onFileTool
      ? async (name: string, args: Record<string, unknown>) => a.onFileTool!(name, args)
      : undefined,
    maxToolRounds: a.toolRounds,
    trace: projectTrace(a),
  });
  /* v6.7.9.2 §10 (CP-04) — the same normalized grounding / code-execution events the Roundtable speaker emits. */
  if (grounding?.length || searchSuggestions?.length || usage?.googleSearchQueries) a.onToolEvent?.({ id: `gemini-web-${crypto.randomUUID()}`, tool: 'web_search', title: grounding?.length ? `Google Search executed · ${grounding.length} sources` : 'Search executed · no citations returned', links: (grounding ?? []).map(g => g.uri).filter(Boolean) as string[], ...(searchSuggestions?.length ? { suggestionsHtml: searchSuggestions } : {}) });
  for (const [i, event] of (codeExecution ?? []).entries()) a.onToolEvent?.({ id: `gemini-code-${Date.now()}-${i}`, tool: 'code_interpreter', title: event.status==='failed'?'Code execution failed':event.status==='executed'?'Code executed by provider':'Code execution requested',status:event.status, code: event.code, output: event.result });
  if (!streamed) a.onChunk(text);
  if (usage) {
    /* settled from the exact dated rate; `null` (unknown price) reports 0 spend rather than a neighbour's rate */
    a.onUsage?.({ ...usage, cost: costUsd ?? 0, receipt: usageReceipt });
  }
}
  );
}

/* ── v6.4.2 (§23) — DEEPSEEK RESPONSES SENDER ────────────────────────────────
   Same callback signature as every other sender, so ChatPage is unchanged: the
   protocol differs, the contract does not. What this does NOT do is reuse the
   chat/completions path — the Responses contract the Model Profile advertises
   is stateless, has a closed input-item list, and silently ignores unsupported
   tool types, so a shared serializer would have advertised a contract the wire
   did not honour.

   Identity, pricing and provenance are preserved by resolving cost through
   `priceFor('deepseek', …)`, which carries the peak/off-peak tier, and by
   logging the work under DeepSeek's own name. */
/** v6.7.9.1 reissue §2 — one DeepSeek provider request through the canonical inference broker. */
function deepSeekBrokeredRound(
  apiKey: string, body: unknown, opts: Parameters<typeof sendChatMessage>[2], signal: AbortSignal | undefined,
  actionId: string, kind: 'initial' | 'tool-continuation', attempt: number, onRetry?: () => void,
): Promise<Response> {
  const endpoint = `${DEEPSEEK_BASE}${DEEPSEEK_RESPONSES_PATH}`;
  const approxIn = Math.ceil(JSON.stringify(body).length / 4);
  const bound = canonicalTextRates('deepseek', opts.model)?.rates;
  const estimate = bound ? (approxIn / 1e6) * bound.input + ((opts.maxTokens ?? 0) / 1e6) * bound.output : 0;
  let gatewayAttempt = 0;
  return fetchWithGatewayRetry(() => {
    gatewayAttempt += 1;
    return inferenceFetch({
      actionId, parentId: opts.trace?.parentId, surface: opts.trace?.surface ?? 'deepseek', provider: 'deepseek', model: opts.model,
      endpoint, kind: gatewayAttempt > 1 ? 'retry' : kind, attempt: attempt + gatewayAttempt - 1,
      budget: opts.trace?.budget, estimatedCostUsd: estimate > 0 ? estimate : null,
    }, endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal,
    });
  }, { signal, onRetry: () => onRetry?.() });
}

/** v6.8.8.13 s2 (C2): a round's body. One that was stopped or dropped on the way is not an empty reply: the request is settled
 *  as unresolved, kept with the turn's receipts, and the turn ends. It used to read as `{}`, so Stop finished the turn as a success. */
async function deepSeekBody(res: Response, signal: AbortSignal | undefined, receipts: UsageReceipt[]): Promise<Record<string, unknown>> {
  try { return await res.json() as Record<string, unknown>; }
  catch (error) {
    if (!signal?.aborted && (!res.ok || error instanceof SyntaxError)) return {};
    const receipt: UsageReceipt = { confidence: 'unknown', source: 'Stopped before DeepSeek reported any usage: unresolved', billing: { pricingConfidence: 'unknown', reconciliationStatus: 'partial' } };
    settleInferenceResponse(res, receipt, { status: signal?.aborted ? 'aborted' : 'unknown' });
    receipts.push(receipt);
    throw error;
  }
}

/** Canonical receipt for one settled DeepSeek round (usage × dated DeepSeek pricing). Returns the receipt object the
 *  broker settled (it stamps request identity, provenance and billing onto it) so the turn can report it. */
function settleDeepSeekRound(res: Response, model: string, usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number }, usd: number): UsageReceipt {
  const reported = usage.inputTokens > 0 || usage.outputTokens > 0;
  const price = deepSeekSettlementPrice(model);
  const receipt: UsageReceipt = {
    inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, cachedInputTokens: usage.cachedInputTokens,
    freshInputTokens: Math.max(0, usage.inputTokens - usage.cachedInputTokens),
    usd: reported && usd > 0 ? usd : undefined,
    confidence: reported && usd > 0 ? 'derived' : 'unknown',
    source: reported ? (usd > 0 ? `DeepSeek usage × ${price?.source ?? 'canonical DeepSeek pricing'} (reservation used the peak-tier bound)` : 'DeepSeek usage reported; price not available') : 'DeepSeek response carried no usage — unresolved exposure',
    pricingAsOf: price?.pricingAsOf,
  };
  settleInferenceResponse(res, receipt, { status: 'ok', model });
  return receipt;
}

/** v6.8.5.1 #62 — the turn's receipt for the seat/message: one round is that round's settled receipt; several are the
 *  shared combineBillingReceipts aggregate of the broker-settled rounds (summed once, never re-priced). */
function deepSeekTurnReceipt(receipts: UsageReceipt[]): UsageReceipt | undefined {
  if (receipts.length <= 1) return receipts[0];
  const combined = combineBillingReceipts(receipts)!;
  const continuations = receipts.length - 1;
  return {
    ...combined,
    freshInputTokens: receipts.reduce((n, r) => n + (r.freshInputTokens ?? 0), 0),
    pricingAsOf: receipts.at(-1)?.pricingAsOf,
    source: `${receipts.length} settled DeepSeek requests (${continuations} continuation${continuations === 1 ? '' : 's'}) · ${receipts.at(-1)?.source ?? 'canonical DeepSeek pricing'}`,
  };
}

export function makeDeepSeekSender(): typeof sendChatMessage {
  return async (apiKey, messages, opts, onChunk, _onSearching, onDone, signal) => {
    const started = performance.now();
    const { body, droppedImages } = buildDeepSeekRequest(messages as never, {
      model: opts.model,
      systemPrompt: opts.systemPrompt,
      maxTokens: opts.maxTokens,
      temperature: opts.temperature,
      /* `minimal` is a Gemini-only rung; DeepSeek's ladder (effortFor) never offers it, so this narrowing is total. */
      reasoningEffort: opts.reasoningEffort === 'minimal' ? 'low' : opts.reasoningEffort,
      appTools: opts.appTools as unknown[] | undefined,
      webSearch: opts.webSearch,
      // One-shot per round. Streaming events were not retrieved, and guessing
      // the sequence would be worse than waiting (§5).
      stream: false,
    });

    /* ── §5 — THE CONTINUATION LOOP ─────────────────────────────────────────
       Stateless means LocAI carries the transcript: each round re-sends the
       whole input plus the model's own `function_call` item and our
       `function_call_output`. The ceiling is the app's existing
       `maxToolRounds`, not an unbounded while — the same bound Claude's
       transport uses, so a looping model costs the same there and here. */
    const maxRounds = Math.max(1, opts.maxToolRounds ?? 6);
    const actionId = opts.trace?.actionId ?? newActionId(opts.trace?.surface ?? 'deepseek');
    const input = [...body.input];
    let totals = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
    let cost = 0;
    /** v6.8.5.1 #62 — each round's broker-settled receipt, reported with the turn. */
    const roundReceipts: UsageReceipt[] = [];
    let ended: string | undefined;
    let finalText = '';
    let rounds = 0;
    /** §5/E7 — surfaced on the receipt so Lessons Learned can see a capped turn. */
    let ceilingHit = false;

    try {
    for (let round = 0; round < maxRounds; round++) {
      rounds = round + 1;
      const roundBody = { ...body, input };
      let retried = false;
      /* v6.7.9.1 reissue §2 — every billable DeepSeek round enters the canonical broker:
         durable admission/reservation with the Hub budget identity before dispatch,
         dispatched marker, failure → unresolved exposure, success → canonical receipt.
         The DeepSeek serializer/continuation loop is unchanged; only the economic
         side door is closed. */
      const res = await deepSeekBrokeredRound(apiKey, roundBody, opts, signal, actionId, round === 0 ? 'initial' : 'tool-continuation', round + 1, () => { retried = true; });
      const payload = await deepSeekBody(res, signal, roundReceipts);
      if (!res.ok) {
        throw new Error(describeProviderFailure({
          provider: 'DeepSeek', endpointFamily: `responses round ${round + 1}`, status: res.status,
          providerRequestId: typeof payload.id === 'string' ? payload.id : undefined,
          retried, detail: deepSeekError(payload, res.status),
        }));
      }

      /* Every round is a charged request, so every round is priced and counted.
         Hiding continuation spend inside the first receipt is how a tool-heavy
         turn comes to look cheaper than it was (§8). */
      const usage = deepSeekUsage(payload);
      totals = {
        inputTokens: totals.inputTokens + usage.inputTokens,
        outputTokens: totals.outputTokens + usage.outputTokens,
        cachedInputTokens: totals.cachedInputTokens + usage.cachedInputTokens,
      };
      const roundUsd = deepSeekRoundCost(opts.model, usage);
      cost += roundUsd;
      roundReceipts.push(settleDeepSeekRound(res, opts.model, usage, roundUsd));

      const calls = deepSeekFunctionCalls(payload);
      const normalized = deepSeekNormalizedOutput(payload);
      const text = normalized.text;
      for (const raw of normalized.diagnostics) logWork({ kind: 'failed', provider: 'deepseek', model: opts.model, tool: 'dsml', title: 'Unparsed provider tool envelope · no tool executed', detail: raw.slice(0, 1500), ok: false });

      if (!calls.length) {
        // Settled. The UI gets the assistant's answer, never raw arguments.
        finalText = text;
        const incomplete = deepSeekIncompleteReason(payload);
        ended = incomplete ?? undefined;
        if (!finalText && incomplete) {
          finalText = `[DeepSeek stopped early: ${incomplete}. Try a shorter question or a larger output budget.]`;
        }
        break;
      }

      if (!opts.onClientTool) {
        // The model asked for a tool this surface does not run. Say so rather
        // than emitting the call as if it were an answer.
        for (const call of calls) opts.onToolEvent?.({ id: call.callId, tool: 'function_call', title: `${call.name} unavailable`, status: 'unavailable' });
        finalText = text || '[DeepSeek asked to use a tool, but no tools are available on this surface.]';
        break;
      }

      // Interim prose (a model may narrate before calling) is shown so the user
      // is not staring at a blank bubble through a multi-round tool turn.
      if (text) onChunk(text);

      const lastRound = round === maxRounds - 1;
      input.push(...calls.map(c => c.item));
      for (const call of calls) {
        let output: string;
        if (lastRound) {
          output = 'The tool-round limit for this turn was reached. Answer with what you already have.';
        } else {
          try {
            output = await opts.onClientTool(call.name, deepSeekCallArgs(call));
          } catch (e) {
            // A failing tool is a RESULT, not a transport error: the model gets
            // the message and can recover or explain.
            output = `Tool error: ${e instanceof Error ? e.message : String(e)}`;
          }
        }
        input.push(deepSeekFunctionOutput(call, output));
        opts.onToolEvent?.({ id: call.callId, tool: 'function_call', title: `${call.name} ${lastRound ? 'unavailable (tool ceiling)' : output.startsWith('Tool error:') ? 'failed' : 'executed'}`, status: lastRound ? 'unavailable' : output.startsWith('Tool error:') ? 'failed' : 'executed', output });
      }

      /* ⚠️ THE CEILING MUST STILL PRODUCE AN ANSWER.
         Ending the loop here would queue the "answer with what you have" output
         and never send it, so a model that kept asking for tools would leave the
         user with an empty bubble — a silent failure that looks like the turn
         did nothing. One final request is made WITHOUT tools, so the model
         cannot ask again and has to reply. */
      if (lastRound) {
        /* The terminal request is a REAL provider call: it is counted in
           `rounds`, priced like any other, cancellable through the same signal,
           and traced separately so six tool-capable rounds plus one forced
           answer read as SEVEN calls rather than six. Folding it into the last
           round would understate both the call count and the spend. */
        rounds += 1;
        ceilingHit = true;
        const settleBody = { ...body, input, tools: undefined };
        /* The forced terminal answer is a real billable request: its own canonical lifecycle. */
        const settle = await deepSeekBrokeredRound(apiKey, settleBody, opts, signal, actionId, 'tool-continuation', rounds);
        const settled = await deepSeekBody(settle, signal, roundReceipts);
        if (settle.ok) {
          const u = deepSeekUsage(settled);
          totals = {
            inputTokens: totals.inputTokens + u.inputTokens,
            outputTokens: totals.outputTokens + u.outputTokens,
            cachedInputTokens: totals.cachedInputTokens + u.cachedInputTokens,
          };
          const terminalUsd = deepSeekRoundCost(opts.model, u);
          cost += terminalUsd;
          roundReceipts.push(settleDeepSeekRound(settle, opts.model, u, terminalUsd));
          const normalized = deepSeekNormalizedOutput(settled);
          finalText = normalized.text;
          for (const raw of normalized.diagnostics) logWork({ kind: 'failed', provider: 'deepseek', model: opts.model, tool: 'dsml', title: 'Unparsed provider tool envelope · no tool executed', detail: raw.slice(0, 1500), ok: false });
        }
        logWork({
          kind: 'run', provider: 'deepseek', model: opts.model, tool: 'responses',
          title: 'DeepSeek terminal response (tool ceiling)',
          detail: `Tools withheld after ${maxRounds} tool-capable rounds so the model had to answer.`,
          ok: settle.ok,
        });
        if (!finalText) {
          finalText = `[DeepSeek kept requesting tools past this turn's limit of ${maxRounds} rounds and did not produce an answer.]`;
        }
      }
    }
    } catch (error) { throw carryInterruptedUsage(error, roundReceipts); }   // v6.8.8.13 s2 (C2): the rounds before Stop were paid for

    if (finalText) onChunk(finalText);
    if (droppedImages > 0) {
      onChunk(`\n\n[${droppedImages} image${droppedImages === 1 ? '' : 's'} were not sent: DeepSeek accepts images in your own messages, not in system or assistant messages.]`);
    }

    logWork({
      kind: 'run', provider: 'deepseek', model: opts.model, tool: 'responses',
      title: `DeepSeek Responses turn${rounds > 1 ? ` · ${rounds} provider calls` : ''}${ceilingHit ? ' · tool ceiling reached' : ''}`,
      detail: `${totals.inputTokens} in (${totals.cachedInputTokens} cached) / ${totals.outputTokens} out · ${resolveTimeTier(DEEPSEEK_FLASH_PRICING)} rate`,
      ms: Math.round(performance.now() - started),
      ok: true,
    });

    onDone({
      inputTokens: totals.inputTokens,
      outputTokens: totals.outputTokens,
      cost: Math.round(cost * 1e9) / 1e9,
      missing: totals.inputTokens === 0 && totals.outputTokens === 0 && !!finalText,
      receipt: deepSeekTurnReceipt(roundReceipts),
      /* Telemetry sees the whole turn: how many provider calls it actually took,
         and whether it ended because the model ran out of tool rounds rather
         than because it was finished. A capped turn that reads as a clean one
         would quietly inflate first-pass rates in Lessons Learned. */
      providerCalls: rounds,
      continuations: Math.max(0, rounds - 1),
      ceilingHit,
      ...(ended ? { finishReason: ended } : {}),   // v6.9 s2: an answer that ran out of room says so, as the other providers' do
    } as never);
  };
}

/** Projects adapter for the same finished DeepSeek Responses transport. */
export function makeDeepSeekProjectSender(apiKey: string, sender: typeof sendChatMessage = makeDeepSeekSender()) {
  return async (a: SendArgs): Promise<void> => {
    const req = productionWire('deepseek', a, 'projects');
    await sender(
      apiKey,
      a.messages,
      {
        model: a.model,
        systemPrompt: a.system,
        cacheIdentity: a.identity?.conversationKey,
        temperature: req.temperature,
        maxTokens: req.maxTokens,
        webSearch: false, ...hostedToolOptions('deepseek', a.model, a as ToolSwitches, 'projects'),
        reasoningEffort: a.reasoningEffort ?? req.effort ?? 'high',
        appTools: a.fileTools as never,
        onClientTool: a.onFileTool,
        maxToolRounds: a.toolRounds ?? 4,
        costPer1M: rateOrNull('deepseek', a.model),
        trace: projectTrace(a),
        onToolEvent: a.onToolEvent,
      },
      a.onChunk,
      () => { /* Projects renders its own activity state. */ },
      u => a.onUsage?.(u),
      a.signal,
      a.onImage,
    );
  };
}
