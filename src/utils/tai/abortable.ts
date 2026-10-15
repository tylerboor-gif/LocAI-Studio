/** Cancel the wait, not the browser permission prompt. Late resources remain attempt-owned. */
export function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) { void work.catch(() => undefined); return Promise.reject(new DOMException('Startup cancelled', 'AbortError')); }
  return new Promise<T>((resolve, reject) => {
    const cancel = () => { signal.removeEventListener('abort', cancel); reject(new DOMException('Startup cancelled', 'AbortError')); };
    signal.addEventListener('abort', cancel, { once: true });
    work.then(value => { signal.removeEventListener('abort', cancel); resolve(value); }, error => { signal.removeEventListener('abort', cancel); reject(error); });
  });
}
