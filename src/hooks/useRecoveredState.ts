import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { readRecovery, writeRecovery } from '../utils/sessionRecovery';
/** Draft and attachment recovery; edits made while loading always win. */
export function useRecoveredState<T>(session: string, field: string, initial: T, valid: (v: unknown) => v is T): [T, Dispatch<SetStateAction<T>>, boolean] {
  const key = `${session}:${field}`;
  const [value, put] = useState(initial);
  const [ready, setReady] = useState(false);
  const dirty = useRef(false), latest = useRef(value), validate = useRef(valid), empty = useRef(initial);
  latest.current = value;
  const set = useCallback<Dispatch<SetStateAction<T>>>(next => { dirty.current = true; put(next); }, []);
  useEffect(() => {
    let live = true;
    void readRecovery(key).then(saved => {
      if (!live) return;
      if (!dirty.current && validate.current(saved)) put(saved);
      setReady(true);
    });
    const reset = (event: Event) => {
      if ((event as CustomEvent).detail !== session) return;
      dirty.current = true; latest.current = empty.current; put(empty.current);
      void writeRecovery(key, empty.current);
    };
    window.addEventListener('locai-session-reset', reset);
    return () => { live = false; window.removeEventListener('locai-session-reset', reset); };
  }, [key, session]);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => { void writeRecovery(key, latest.current); }, 400);
    return () => clearTimeout(timer);
  }, [ready, value, key]);
  useEffect(() => {
    if (!ready) return;
    const flush = () => { void writeRecovery(key, latest.current); };
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', hide);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); flush(); };
  }, [ready, key]);
  return [value, set, ready];
}
export function isRecoveryFiles(v: unknown): v is Array<{name: string; text: string}> {
  return Array.isArray(v) && v.every(f => f && typeof f.name === 'string' && typeof f.text === 'string');
}
