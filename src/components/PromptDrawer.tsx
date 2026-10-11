// ── Prompt drawer (v4.1.5) ───────────────────────────────────────────────────
// The mockup mounts prompts on the COMPOSER, not in a sidebar or a rail: a
// "Prompts" chip beside the model, opening upward into a searchable popover.
// That is right — a saved prompt is something you reach for while writing one,
// so it belongs where you are typing.
//
// The delivery mechanism is context rather than props. FloatingCommandBar is
// shared by nine pages, each rendering it themselves; threading a prop through
// all of them would be nine edits and nine chances to miss one. App provides
// once, the composer consumes, and no page component changes at all.
//
// The popover's contents are the real PromptLibrary — versions, move-to-tab,
// delete, export and import all keep working. Only its container moved.

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ProviderKey, ToolId } from '../types';
import { toolsFor } from '../utils/toolCapabilities';

interface DrawerValue {
  /** Saved prompts for the current tab, for the chip's count. */
  count: number;
  /** The shelf itself. Null in Ty Mode, which keeps it in the sidebar. */
  shelf: ReactNode | null;
}

const PromptDrawerContext = createContext<DrawerValue>({ count: 0, shelf: null });

// ── Dual controls (v4.2) ─────────────────────────────────────────────────────
// Generative image/video pages show their controls in BOTH the composer and the
// rail while the new placement beds in. They are not two copies kept in sync —
// they are the SAME controlled components rendered twice, each reading the same
// page state and calling the same setters, so a change in one IS the change in
// the other. Nothing to synchronise means nothing to drift.
//
// Delivered by portal rather than by lifting state: the chips node is rebuilt on
// every page render, so pushing it upward through a setState would re-render the
// owner and rebuild it again, forever.
interface ControlsValue {
  /** The rail's mount node, or null when this page has no rail slot. */
  slot: HTMLElement | null;
  /** Changes on every navigation, so mounted-but-hidden pages re-test whether
   *  they are the visible one. */
  pageKey: string;
}
const ControlsContext = createContext<ControlsValue>({ slot: null, pageKey: '' });

export function ControlsSlotProvider(
  { slot, pageKey, children }: { slot: HTMLElement | null; pageKey: string; children: ReactNode },
) {
  return <ControlsContext.Provider value={{ slot, pageKey }}>{children}</ControlsContext.Provider>;
}

/**
 * The rail mount node, but ONLY for the page the user is actually looking at.
 *
 * v4.2.0 shipped a bad assumption: that the composer asking for the slot was the
 * visible one. Generative pages stay MOUNTED and hide with display:none, so
 * every one of them portalled its controls into the same rail at once — seven
 * stacked CONTROLS blocks showing every provider's settings simultaneously.
 *
 * A hidden element has no offsetParent, which is the cheapest honest test of
 * "am I on screen". Re-run on navigation, and never during render.
 */
export function useControlsSlot(hostRef: React.RefObject<HTMLElement | null>) {
  const { slot, pageKey } = useContext(ControlsContext);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = hostRef.current;
    setVisible(!!el && el.offsetParent !== null);
  }, [pageKey, slot, hostRef]);
  return visible ? slot : null;
}

/**
 * v5.2.5.1 — the shelf, for surfaces that render their own composer.
 *
 * The generative tabs get the real `PromptLibrary` — edit, delete, versions,
 * send-to-tab, export — because they render `FloatingCommandBar`, which pulls
 * it from this context. `ChatPage` renders its own composer and had its own
 * simplified list: load-only, no editing, no versions, no send-to. Ty found the
 * asymmetry immediately, and it is the same class of fault as the memory
 * dispatch and the model gate — one capability, two implementations, and the
 * second one always the poorer.
 */
export function usePromptShelf(): DrawerValue {
  return useContext(PromptDrawerContext);
}

export function PromptDrawerProvider({ value, children }: { value: DrawerValue; children: ReactNode }) {
  return <PromptDrawerContext.Provider value={value}>{children}</PromptDrawerContext.Provider>;
}

/**
 * Rendered inside the composer's chip row. Returns null when there is no shelf
 * to show, so Ty Mode's composer is untouched.
 */
export function PromptDrawerChip() {
  const { count, shelf } = useContext(PromptDrawerContext);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Close on outside click and on Escape. Both are expected of a popover, and
  // without the key handler a keyboard user has no way out of it.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!shelf) return null;

  return (
    <div className="promptdrawer" ref={wrapRef}>
      <button
        type="button"
        className={`chip promptdrawer-chip ${open ? 'on' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(o => !o)}
        title="Saved prompts for this tab"
      >
        <span aria-hidden>☰</span> Prompts
        {count > 0 && <span className="promptdrawer-count">{count}</span>}
      </button>

      {open && (
        <div className="promptdrawer-pop" role="dialog" aria-label="Saved prompts">
          {shelf}
        </div>
      )}
    </div>
  );
}

// ── Slash palette (v4.3.2) ───────────────────────────────────────────────────
// Typing "/" at the start of an empty-ish composer opens a filtered command
// list. Entirely client-side: no API call, no provider dependency, so it works
// identically on every tab including the local backends.
//
// It is the same shape as the proposal card by design — the card is this
// palette with the fields already filled in by the model. One interface, two
// ways of arriving at it.

export interface SlashCommand {
  id: string;
  label: string;
  hint: string;
  /** Replaces the composer text, or leaves it alone when it returns null. */
  run: (current: string) => string | null;
}

export function useSlashPalette(
  value: string,
  commands: SlashCommand[],
): { open: boolean; matches: SlashCommand[]; query: string } {
  // Only a leading slash counts. A slash mid-prompt is almost always a date, a
  // ratio or a path, and hijacking those would make the composer feel broken.
  const m = /^\/([\w-]*)$/.exec(value.trimStart());
  const query = m ? m[1].toLowerCase() : '';
  const open = !!m;
  const matches = open
    ? commands.filter(c =>
        c.id.includes(query) || c.label.toLowerCase().includes(query))
    : [];
  return { open, matches, query };
}

/**
 * Commands available on every composer. Kept here rather than per page so the
 * palette is identical everywhere — a command that works on one tab and not the
 * next would be worse than no command at all.
 *
 * Everything here is text manipulation or a UI toggle. Nothing calls an API and
 * nothing spends money: the palette is a shortcut, not an actor. Actions that
 * cost something arrive as proposal cards instead, where they can be approved.
 */
/**
 * v4.5 — chat/code slash commands, built from the tool registry.
 *
 * The palette used to be image-prompt shortcuts only. On a chat tab the
 * interesting question is "can THIS model look things up", and the honest
 * answer differs per provider — Kimi has no code sandbox, only Gemini can read
 * a URL. So the list is generated: a provider that gains a tool gains a slash
 * command, and one that lacks a tool never offers it.
 *
 * The commands do not flip the toggle for you. Turning a tool on is a spend
 * decision, and silently enabling a billed capability because someone typed a
 * slash is the kind of surprise this app does not do. They write the ASK; the
 * hint says where the switch is.
 */
export function toolSlashCommands(provider: ProviderKey): SlashCommand[] {
  const strip = (cur: string) => cur.replace(/^\/\w*\s*/, '').trim();
  const ASK: Partial<Record<ToolId, { label: string; hint: string; ask: string }>> = {
    webSearch: {
      label: 'Look it up online',
      hint: 'asks the model to search before answering · needs Web search on',
      ask: 'Search the web before answering, and tell me where you read it.',
    },
    xSearch: {
      label: 'Check X',
      hint: 'asks for posts and threads rather than the wider web · needs X search on',
      ask: 'Check what people are posting on X about this, and say who said it.',
    },
    codeInterpreter: {
      label: 'Work it out in code',
      hint: 'asks it to compute rather than estimate · needs Code interpreter on',
      ask: 'Work this out by writing and running code rather than estimating, and show the code.',
    },
    imageGeneration: {
      label: 'Draw it',
      hint: 'asks for a picture in the reply · needs Image generation on',
      ask: 'Draw this as an image in your reply.',
    },
    fileSearch: {
      label: 'Search my documents',
      hint: 'asks it to quote your uploaded files · needs File search on',
      ask: 'Search my uploaded documents for this and quote the relevant parts.',
    },
    urlContext: {
      label: 'Read this link',
      hint: 'Gemini only — reads the page properly · needs Read a URL on',
      ask: 'Read the linked page in full before answering, and quote what it actually says.',
    },
  };

  return toolsFor(provider).flatMap(spec => {
    const a = ASK[spec.id];
    if (!a) return [];
    return [{
      id: `tool-${spec.id}`,
      label: `${spec.glyph} ${a.label}`,
      hint: a.hint,
      run: (cur: string) => {
        const rest = strip(cur);
        return rest ? `${rest}\n\n${a.ask}` : a.ask;
      },
    }];
  });
}

/** Schema shortcut. Available everywhere; honest that enforcement varies. */
export const SCHEMA_SLASH_COMMAND: SlashCommand = {
  id: 'shape',
  label: '⌗ Ask for a filled-in form',
  hint: 'structured answer — build the exact shape in the settings rail',
  run: (cur) => {
    const rest = cur.replace(/^\/\w*\s*/, '').trim();
    const ask = 'Reply with a single JSON object and nothing else — no preamble, no markdown fences.';
    return rest ? `${rest}\n\n${ask}` : ask;
  },
};

export const BASE_SLASH_COMMANDS: SlashCommand[] = [
  {
    id: 'wide',
    label: 'Landscape framing',
    hint: 'appends a 16:9 hint to the prompt',
    run: (cur) => `${cur.replace(/^\/\w*\s*/, '')}, wide 16:9 composition`.replace(/^, /, ''),
  },
  {
    id: 'portrait',
    label: 'Portrait framing',
    hint: 'appends a 9:16 hint to the prompt',
    run: (cur) => `${cur.replace(/^\/\w*\s*/, '')}, tall 9:16 composition`.replace(/^, /, ''),
  },
  {
    id: 'detail',
    label: 'Ask for more detail',
    hint: 'appends a fidelity hint',
    run: (cur) => `${cur.replace(/^\/\w*\s*/, '')}, highly detailed, sharp focus`.replace(/^, /, ''),
  },
  {
    id: 'clear',
    label: 'Clear the composer',
    hint: 'empties the box',
    run: () => '',
  },
];
