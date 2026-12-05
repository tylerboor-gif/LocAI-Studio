// ── steadyTimer.ts (v6.8.8.5 session 3, Gate 0.2) — timers a running Hub job depends on, kept steady in a hidden page ──
//
// A browser slows a hidden page's timers (Chrome: to about once a minute after five minutes hidden; Safari likewise when
// the display sleeps). On Ty's Mac (12-03, job_mx7mlc44_6mv6) the lease heartbeat, every 8 s with a 30 s lease, came
// late, the renewal was refused as stale, and the run aborted itself nine minutes after he walked away. The lease now
// treats a late renewal by its own owner as the owner (hubOwnership); this keeps the timers themselves on time.
//
// A dedicated worker's timers are not throttled like the page's, and a message it posts is a task, not a timer, so the
// page runs the callback on time. Where no worker can be made (Node, a test), the plain timers are used. Each tick is a
// message from one shared worker; the page keeps the callbacks.

type Tick = () => void;
interface Clock { every(ms: number, fn: Tick): () => void }

const plain: Clock = {
  every(ms, fn) { const h = setInterval(fn, ms); return () => clearInterval(h); },
};

const WORKER_SOURCE = `const t=new Map();onmessage=e=>{const d=e.data;if(d.op==='start'){t.set(d.id,setInterval(()=>postMessage(d.id),d.ms));}else if(d.op==='once'){t.set(d.id,setTimeout(()=>{t.delete(d.id);postMessage(d.id);},d.ms));}else{clearInterval(t.get(d.id));clearTimeout(t.get(d.id));t.delete(d.id);}};`;

let worker: Worker | null | undefined;
const ticks = new Map<number, Tick>();
let nextId = 1;
function steadyWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') return (worker = null);
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    worker = new Worker(url);
    worker.onmessage = (e: MessageEvent<number>) => ticks.get(e.data)?.();
    worker.onerror = () => { worker = null; };
  } catch { worker = null; }
  return worker;
}

let clock: Clock | null = null;
/** For tests: a clock that fires as a throttled page would. `null` restores the default. */
export function setSteadyClock(c: Clock | null): void { clock = c; }

/** An interval that keeps time in a hidden page. Returns its stop. */
export function steadyInterval(fn: Tick, ms: number): () => void {
  if (clock) return clock.every(ms, fn);
  const w = steadyWorker();
  if (!w) return plain.every(ms, fn);
  const id = nextId++;
  ticks.set(id, fn);
  w.postMessage({ op: 'start', id, ms });
  return () => { ticks.delete(id); worker?.postMessage({ op: 'stop', id }); };
}

/** A wait that keeps time in a hidden page; rejects with the signal's reason when it is aborted. */
export function steadyWait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason ?? new Error('aborted')); return; }
    let stop = () => {};
    const onAbort = () => { stop(); reject(signal!.reason ?? new Error('aborted')); };
    const done = () => { stop(); signal?.removeEventListener('abort', onAbort); resolve(); };
    if (clock) stop = clock.every(ms, done);
    else {
      const w = steadyWorker();
      if (!w) { const h = setTimeout(done, ms); stop = () => clearTimeout(h); }
      else {
        const id = nextId++;
        ticks.set(id, done);
        w.postMessage({ op: 'once', id, ms });
        stop = () => { ticks.delete(id); worker?.postMessage({ op: 'stop', id }); };
      }
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
