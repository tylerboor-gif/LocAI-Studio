// Diagnosis-turn policy lives on the conversation handoff and applies to ONE
// send (plus its continuations via the caller's ref). It does not rewrite Chat prefs.
import { conversationById, patchConversation } from './conversationStore';
import { DEFAULT_DIAGNOSIS_POLICY, type DiagnosisPolicy } from './ticketEstimate';

export interface DiagnosisTurn {
  policy: DiagnosisPolicy;
  model?: string;
}

export function peekDiagnosisTurn(conversationId?: string): DiagnosisTurn | null {
  if (!conversationId) return null;
  const h = conversationById(conversationId)?.handoff;
  if (!h?.diagnosisPolicy) return null;
  return { policy: { ...DEFAULT_DIAGNOSIS_POLICY, ...h.diagnosisPolicy }, model: h.diagnosisModel };
}

export function attachDiagnosisTurn(conversationId: string, turn: DiagnosisTurn): void {
  const c = conversationById(conversationId);
  if (!c) return;
  patchConversation(conversationId, {
    handoff: { ...(c.handoff ?? { at: Date.now() }), diagnosisPolicy: turn.policy, diagnosisModel: turn.model },
  });
}

export function clearDiagnosisTurn(conversationId?: string): void {
  if (!conversationId) return;
  const c = conversationById(conversationId);
  if (!c?.handoff?.diagnosisPolicy) return;
  const { diagnosisPolicy: _p, diagnosisModel: _m, ...rest } = c.handoff;
  patchConversation(conversationId, { handoff: rest });
}

export interface ConversationSendConfig {
  model: string;
  memory?: boolean;
  webSearch?: boolean;
  codeInterpreter?: boolean;
  toolRounds?: number;
  turnCeiling?: number;
}

/** Production overlay used by Chat for a diagnosis turn, including continuations. */
export function diagnosisSendOverlay(config: ConversationSendConfig, turn: DiagnosisTurn | null): ConversationSendConfig {
  if (!turn) return config;
  return {
    model: turn.model || config.model,
    memory: turn.policy.memory,
    webSearch: turn.policy.webSearch,
    codeInterpreter: turn.policy.codeInterpreter,
    toolRounds: turn.policy.maxToolRounds,
    turnCeiling: turn.policy.spendCeilingUsd,
  };
}

export function diagnosisCeilingHit(spent: number, turn: DiagnosisTurn | null, fallbackCeiling?: number): boolean {
  const cap = turn ? turn.policy.spendCeilingUsd : (fallbackCeiling ?? 0);
  return cap > 0 && spent >= cap;
}
