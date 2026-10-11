/**
 * v6.8.3 Gate B — who answers when TAI speaks through a transport-only adapter (Apple local speech).
 *
 * The local Laya Governor is a typed-decision model, NOT a chat model, and is never used to fabricate
 * conversation. Until the owner authorizes a conversational backend, Apple speech is exercised with this
 * disclosed deterministic responder: every reply says it is fixture dialogue. It carries no authority.
 */
import type { TaiResponderSource } from './sessionProtocol';

export interface TaiResponder {
  readonly source: TaiResponderSource;
  readonly label: string;
  respond(userText: string, context: { turnIndex: number }): Promise<string>;
}

export function createFixtureResponder(): TaiResponder {
  return {
    source: 'fixture',
    label: 'Fixture dialogue (no conversation model connected)',
    async respond(userText, { turnIndex }) {
      const heard = userText.length > 160 ? `${userText.slice(0, 157)}…` : userText;
      return `Fixture reply ${turnIndex}: I heard “${heard}”. No conversation model is connected, so this is deterministic test dialogue spoken on this Mac.`;
    },
  };
}
