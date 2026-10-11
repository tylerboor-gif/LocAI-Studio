/** Current conversation recovery. One key per Chat/Code surface; no auto-send. */
import { useState, useCallback, useEffect, useRef } from 'react';
import type { ChatMessage } from '../types';
import type { ChatConfig } from '../components/ChatConfigPanel';
import { readRecovery, writeRecovery } from '../utils/sessionRecovery';

export interface ChatSession {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  input: string;
  setInput: (v: string) => void;
  config: ChatConfig;
  setConfig: React.Dispatch<React.SetStateAction<ChatConfig>>;
  patchConfig: (patch: Partial<ChatConfig>) => void;
  resetConversation: () => void;
}
export function useChatSession(key: string, defaults: ChatConfig): ChatSession {
  const [messages, putMessages] = useState<ChatMessage[]>([]);
  const [input, putInput] = useState('');
  const [config, putConfig] = useState(defaults);
  const [ready, setReady] = useState(false);
  const dirty = useRef({ messages: false, input: false, config: false });
  const setMessages = useCallback<ChatSession['setMessages']>(v => { dirty.current.messages = true; putMessages(v); }, []);
  const setInput = useCallback((v: string) => { dirty.current.input = true; putInput(v); }, []);
  const setConfig = useCallback<ChatSession['setConfig']>(v => { dirty.current.config = true; putConfig(v); }, []);
  useEffect(() => {
    let live = true;
    void readRecovery(key).then(saved => {
      if (!live) return;
      if (saved && Array.isArray(saved.messages)) {
        if (!dirty.current.messages) putMessages(saved.messages.filter((m: unknown) => m && typeof m === 'object' && typeof (m as ChatMessage).content === 'string').map((m: ChatMessage) => m.isStreaming
          ? { ...m, isStreaming: false, content: `${m.content || ''}\n\n[Interrupted by reload. This request was not automatically resent.]` } : m));
        if (!dirty.current.input && typeof saved.input === 'string') putInput(saved.input);
        if (!dirty.current.config && saved.config) putConfig(c => ({ ...c, ...saved.config }));
      }
      setReady(true);
    });
    return () => { live = false; };
  }, [key]);
  const latest = useRef({ messages, input, config });
  latest.current = { messages, input, config };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    void writeRecovery(key, latest.current);
  }, [key]);
  useEffect(() => {
    if (!ready || timer.current) return;
    // Throttle, rather than debounce: a long stream still gets checkpoints.
    timer.current = setTimeout(flush, 500);
  }, [ready, messages, input, config, flush]);
  useEffect(() => {
    if (!ready) return;
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hide);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); flush(); };
  }, [ready, flush]);
  const patchConfig = useCallback((patch: Partial<ChatConfig>) => setConfig(c => ({ ...c, ...patch })), [setConfig]);
  const resetConversation = useCallback(() => {
    setMessages([]); setInput('');
    latest.current = { ...latest.current, messages: [], input: '' };
    flush();
    window.dispatchEvent(new CustomEvent('locai-session-reset', { detail: key }));
  }, [setMessages, setInput, flush, key]);
  return { messages, setMessages, input, setInput, config, setConfig, patchConfig, resetConversation };
}
