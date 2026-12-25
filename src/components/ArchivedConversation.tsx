/**
 * ArchivedConversation — an archived Interact conversation, read-only.
 *
 * Stands in place of the live chat while the owner reads it (see `openArchivedView` in utils/conversationStore.ts). It has
 * no composer and no way to write: turns are drawn with the shared turn blocks the live chat uses, and the bar where the
 * composer would be says why it is missing and offers Restore.
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import type { ChatMessage, ProviderKey } from '../types';
import { closeArchivedView, type InteractConversation } from '../utils/conversationStore';
import { restoreNow } from '../utils/conversationActions';
import { SPEAKER_META, type Speaker } from '../utils/roundtable';
import { InterleavedTurn } from './TurnBody';
import { ConversationEvidence } from './ConversationEvidence';
import { MediaBlock } from './ChatMedia';
import { Badge, Button, ButtonRow } from './ui';

/** The speaker table calls OpenAI's seat `gpt`; every other provider has one spelling. */
const speakerFor = (p: ProviderKey): Speaker => (p === 'openai' ? 'gpt' : p);
const SENT: Record<NonNullable<ChatMessage['attachments']>[number]['state'], string> = {
  full: 'sent in full', truncated: 'sent, but cut short', omitted: 'not sent',
};

function ArchivedTurn({ msg, provider }: { msg: ChatMessage; provider: ProviderKey }) {
  const who = SPEAKER_META[speakerFor(provider)];
  const mine = msg.role === 'user';
  return (
    <div className={`archived-chat-turn ${msg.role}`} style={{ '--turn-tint': who.tint } as CSSProperties}>
      {!mine && (
        <div className="archived-chat-who">
          <strong>{who.label}</strong>
          <span>{msg.servedModel ?? msg.effectiveModel ?? 'Model not recorded'}{msg.isStreaming ? ' · still answering' : ''}</span>
        </div>
      )}
      <div className={`chat-bubble ${msg.role}`}>
        {mine && msg.imageDataUri && <MediaBlock seg={{ type: 'image', url: msg.imageDataUri, alt: 'attached' }} />}
        {!mine && msg.generatedImages?.map((uri, i) => <MediaBlock key={i} seg={{ type: 'image', url: uri, alt: 'generated image' }} />)}
        {mine
          ? <div className="archived-chat-said">{msg.content}</div>
          : <InterleavedTurn turn={msg.id} content={msg.content} activity={msg.workLog} evidence={msg.toolEvents} />}
        {mine && !!msg.attachments?.length && (
          <div className="archived-chat-files">
            {msg.attachments.map((a, i) => <Badge key={i} title={`${a.name}: ${SENT[a.state]}`}>{a.name}</Badge>)}
          </div>
        )}
        {!mine && <ConversationEvidence message={msg} live={msg.isStreaming} />}
      </div>
      {!!msg.timestamp && (
        <time className="archived-chat-when" title={new Date(msg.timestamp).toLocaleString()}>
          {new Date(msg.timestamp).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </time>
      )}
    </div>
  );
}

export function ArchivedConversation({ conversation }: { conversation: InteractConversation }) {
  /* Opens where the live chat would: at the last thing said. */
  const end = useRef<HTMLDivElement | null>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'end' }); }, [conversation.id]);
  return (
    <section className="archived-chat" aria-label={`Archived chat: ${conversation.title}`} data-archived-view={conversation.id}>
      {conversation.messages.map(m => <ArchivedTurn key={m.id} msg={m} provider={conversation.provider} />)}
      {!conversation.messages.length && <p className="archived-chat-empty">Nothing was said in this chat.</p>}
      {conversation.input.trim() && (
        <p className="archived-chat-empty">Unsent draft, kept for when you restore it: {conversation.input}</p>
      )}
      <div ref={end} className="archived-chat-end" />
      <div className="chat-composer-shell floating-command-bar" data-tai-avoid>
        <div className="chat-composer-pill archived-chat-bar" role="note">
          <p>This chat is archived. You can read it, and restore it to write in it again.</p>
          <ButtonRow>
            <Button size="sm" variant="quiet" onClick={() => closeArchivedView(conversation.surfaceKey)}>Back to current chat</Button>
            <Button size="sm" variant="primary" onClick={() => restoreNow(conversation)}>Restore</Button>
          </ButtonRow>
        </div>
      </div>
    </section>
  );
}
