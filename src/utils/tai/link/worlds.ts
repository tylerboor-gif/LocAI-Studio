// ── link/worlds.ts (v6.8.8.14 session 2, Gate B1) — LocAI's worlds for his iPhone, as TIA Link's window asks for them ──
//
// Making a picture, asking a model in Interact and the Gallery live in LocAI's open page: its senders, its keys, its storage (D67). The page registers
// what it can do here (App.tsx), and the window's end of the link (desktopLink.ts) hands it what Home passed on from a phone. No page, no desk: Home says that the
// tab is not awake, and nothing waits.
import type { EventBodies, MindAnswer } from './protocol';

type Fields = Record<string, unknown>;
export type WorldEvent = 'make.progress' | 'make.done' | 'ask.delta' | 'ask.done';
export type TellWorld = <T extends WorldEvent>(type: T, body: EventBodies[T]) => void;
export interface WorldsDesk {
  /** What this would cost by LocAI's own prices, and whether it may be: his Hard Stop, Zero-egress, a key, a model that is still here. Nothing is sent. */
  quote(b: Fields): Promise<MindAnswer>;
  /** Begins, and answers that it did. What comes of it is told as it happens, and ends with `make.done`. */ make(id: string, b: Fields, tell: TellWorld): Promise<MindAnswer>;
  /** An Interact turn, the same way; it ends with `ask.done`. */ ask(id: string, b: Fields, tell: TellWorld): Promise<MindAnswer>;
  stop(id: string): MindAnswer;
  gallery(kind: string, b: Fields): Promise<MindAnswer>;
}
let desk: WorldsDesk | null = null;
export function setWorldsDesk(d: WorldsDesk | null): () => void { desk = d; return () => { if (desk === d) desk = null; }; }
export const worldsDesk = (): WorldsDesk | null => desk;

/** The kinds Home asks a window for, answered by the desk; null: not one of them. */
export function askWorlds(kind: string, b: Fields, tell: TellWorld): Promise<MindAnswer> | null {
  if (!/^(?:work\.(?:quote|stop)|make|ask|gallery\.[a-z]+)$/.test(kind)) return null;
  const d = desk; if (!d) return Promise.resolve({ ok: false, code: 'tab-not-awake', reason: 'LocAI on your Mac is still opening.' });
  if (kind === 'work.quote') return d.quote(b);
  if (kind === 'work.stop') return Promise.resolve(d.stop(String(b.id ?? '')));
  if (kind === 'make') return d.make(String(b.id ?? ''), b, tell);
  if (kind === 'ask') return d.ask(String(b.id ?? ''), b, tell);
  return d.gallery(kind.slice('gallery.'.length), b);
}
