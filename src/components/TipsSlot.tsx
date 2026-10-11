import { createPortal } from 'react-dom';
// ── components/TipsSlot.tsx (v5.3.1) ─────────────────────────────────────────
//
// A WAY BACK TO THE TIPS.
//
// The tips panels were never dismissed — they live inside each page's EMPTY
// state, so the first message pushes them out of existence. For the
// non-technical reader they were written for, that is the worst possible
// lifetime: available only before you have any idea what to ask, gone the moment
// you might have a question.
//
// So the tips move out of the empty state and into a pill beside the page
// heading, where they can be reopened for as long as the page exists.
//
// ── WHY A SLOT AND NOT A PROP ───────────────────────────────────────────────
// `StudioPageHeader` is rendered ONCE in App's <main>, deliberately, so that no
// page can end up without a heading. The tips belong to the individual page
// mounts, which are keep-alive and hidden with display:none. Threading a node
// from thirty-nine mounts up to one header would mean thirty-nine new props.
//
// This is the same shape `ControlsSlotProvider` already uses for the rail, and
// it inherits the same hard-won rule: hidden pages stay MOUNTED, so a page must
// only publish while it is actually on screen. `pageKey` is the discriminator —
// the publisher states which page it is, and the header shows only the tips
// belonging to the page currently being rendered.

import {
  createContext, useContext, useEffect, useRef, useState, type ReactNode,
} from 'react';

interface TipsEntry { pageKey: string; node: ReactNode }

/* ⚠️ v5.4.1 — A SUBSCRIBE STORE, NOT CONTEXT STATE.
   This held the entry in `useState` inside a provider mounted around the WHOLE
   app, so every publish re-rendered every page. That turned one careless caller
   into a loop that took the tab down; it would have been wasteful even without
   the loop, because the tips node changes on navigation and nothing else needs
   to hear about it.
   Same shape as `attention.ts` and `workLog.ts`: a module singleton with
   subscribe/notify. Only `TipsPill` re-renders now. The provider stays so the
   mount site and the import path are unchanged. */
let current: TipsEntry | null = null;
const listeners = new Set<() => void>();

function publishEntry(e: TipsEntry | null): void {
  if (current === e) return;
  if (current && e && current.pageKey === e.pageKey && current.node === e.node) return;
  current = e;
  for (const fn of listeners) fn();
}

function subscribeTips(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

const TipsContext = createContext<{
  publish: (e: TipsEntry | null) => void;
  activePage: string;
}>({ publish: publishEntry, activePage: '' });

export function TipsSlotProvider({ children, activePage }: { children: ReactNode; activePage: string }) {
  return (
    <TipsContext.Provider value={{ publish: publishEntry, activePage }}>
      {children}
    </TipsContext.Provider>
  );
}

/**
 * Publishes this page's tips for as long as it is the visible page.
 *
 * `active` is the caller's own answer to "am I on screen" — ChatPage knows,
 * because App only renders one page's KeepAlive with `show`. Publishing from a
 * hidden mount is exactly the fault v4.2.0 shipped with the controls slot.
 */
export function usePublishTips(pageKey: string, node: ReactNode, active: boolean, revision?: string): void {
  const { publish } = useContext(TipsContext);
  /* ⚠️ v5.4.1 — THE NODE IS HELD IN A REF AND IS NOT A DEPENDENCY.
     It was. JSX builds a new object on every render, so a caller that passed an
     element inline — which ProjectWorkspace did — made this effect fire every
     render. Each fire called `publish`, which set state in the provider, which
     re-rendered the tree, which built another element, which fired again. A
     render loop with no exit, running whether or not the user was doing
     anything: the tab stuttered, typing lagged, and it eventually died while
     sitting idle.
     Memoising the caller fixes that one caller. Holding the node here fixes the
     hook, so the next surface to publish tips cannot fall in the same hole. The
     node is read at publish time; a caller whose tips genuinely change should
     supply a stable semantic `revision` with them. */
  const nodeRef = useRef(node);
  nodeRef.current = node;
  useEffect(() => {
    if (!active) return;
    publish({ pageKey, node: nodeRef.current });
    return () => { if (current?.pageKey === pageKey) publish(null); };
  }, [publish, pageKey, active, revision]);
}

/* ── v6.1.2 — THE BANNER SLOT ────────────────────────────────────────────────
   Ty wants the Hub's spend scoreboard on the title row, sharing it with the
   "Hub" identifier and the tips pill, at hero size and never truncated. That
   row belongs to StudioRail's PageHead, which no workspace can reach — so it
   gets the same treatment tips already have: a page publishes a node, one slot
   renders it, and nothing else in the tree re-renders. Same store shape, same
   node-in-a-ref rule (a fresh element as a dependency is the v5.4.1 render
   loop), deliberately, so the next surface that wants a header readout does not
   invent a third mechanism. */
let bannerEntry: TipsEntry | null = null;
const bannerListeners = new Set<() => void>();
function publishBanner(e: TipsEntry | null) {
  bannerEntry = e;
  for (const fn of [...bannerListeners]) { try { fn(); } catch { /* keep going */ } }
}
export function usePublishBanner(pageKey: string, node: ReactNode, active: boolean): void {
  const nodeRef = useRef(node);
  nodeRef.current = node;
  useEffect(() => {
    if (!active) return;
    publishBanner({ pageKey, node: nodeRef.current });
    return () => publishBanner(null);
  });
}
/** Renders whatever the visible page published for the title row. */
export function BannerSlot() {
  const [entry, setEntry] = useState<TipsEntry | null>(bannerEntry);
  useEffect(() => {
    const fn = () => setEntry(bannerEntry);
    bannerListeners.add(fn);
    fn();
    return () => { bannerListeners.delete(fn); };
  }, []);
  if (!entry) return null;
  return <div className="studio-banner">{entry.node}</div>;
}

/** The pill and the panel. Renders nothing at all when no page has published. */
export function TipsPill() {
  const { activePage } = useContext(TipsContext);
  // v5.4.1 — subscribes to the store rather than reading context state, so a
  // publish re-renders this pill and nothing else.
  const [entry, setEntry] = useState<TipsEntry | null>(current);
  useEffect(() => subscribeTips(() => setEntry(current)), []);
  const [open, setOpen] = useState(false);

  // Escape closes, like every other overlay in the app.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // A new page's tips start closed. Without this, opening tips on one tab
  // silently opens them on the next one you visit.
  useEffect(() => { setOpen(false); }, [entry?.pageKey]);

  if (!entry || entry.pageKey !== activePage) return null;

  return (
    <>
      <button
        type="button"
        className={`tips-pill${open ? ' tips-pill-open' : ''}`}
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        title={open ? 'Hide the tips for this page' : 'Show the tips for this page'}
      >
        <span aria-hidden>💡</span>
        <span>Tips</span>
      </button>
      {open && createPortal(
        <>
          {/* v5.3.2 — click anywhere to dismiss. A popover with no way out but
              the button it came from is a trap on a touch screen. */}
          <div className="tips-scrim" onClick={() => setOpen(false)} aria-hidden />
          <div className="tips-panel" role="dialog" aria-label="Tips for this page">
            <button
              type="button"
              className="tips-panel-close"
              onClick={() => setOpen(false)}
              aria-label="Close tips"
            >×</button>
            {entry.node}
          </div>
        </>, document.body
      )}
    </>
  );
}
