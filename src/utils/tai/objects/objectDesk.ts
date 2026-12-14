// ── objects/objectDesk.ts (v6.8.7.3 D8) — keeping objects from the Desk Lab stage, outside React ──
// One per ReplicaStage (`keptDeskFor`). It keeps a copy (its cut-out, other side, name and TIA's notes) through the
// store client (keptObjects.ts), lists what is kept for the drawer, puts one back on the stage, deletes one or all, and
// answers the owner's spoken object turns (objectIntents.ts). Every sentence it says comes after the store answered.
// It remembers which copy on the stage came from which kept object, so "forget this object" deletes the right one.
import { pngDataUri } from '../senses/objectLift';
import { turntableViews, type Replica, type ReplicaStage } from '../senses/replicaStage';
import { attachKeptShape, clearKeptObjects, deleteKeptObject, findKeptObject, fitKeptViews, getKeptObject, keepObject, listKeptObjects, updateKeptObject, type KeptObjectMeta } from './keptObjects';
import { objectIntentOf } from './objectIntents';
import { sayDate } from '../dateWords';

export const SHELF_FULL_LINE = 'The shelf is full. Push one away to make room, then put it on the stage again.';
const THUMBS_MAX = 40;
const errWords = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 200);
const png = (b: Uint8Array) => new Blob([b as BlobPart], { type: 'image/png' });
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const q = (s: string) => `“${s}”`;
/** The plain name a copy is kept under when TIA hasn't named it. */
export function defaultObjectName(at = new Date(), now?: Date): string { return `Object kept ${sayDate(at, { now })}`; }   // v6.8.8.8 s7 Gate S: dateWords.ts
/** Files the store could not remove, in words (empty when none were left). */
const leftWords = (n: number) => n > 0 ? ` ${n} file${n === 1 ? '' : 's'} couldn’t be removed from the Mac.` : '';

export interface KeptDeskState {
  objects: KeptObjectMeta[] | null; loading: boolean; error: string | null;
  /** one plain line about the latest action in the drawer */ line: string | null;
  /** small pictures by kept id (data URIs), loaded while the drawer is open */ thumbs: Record<string, string>;
  /** copy on the stage → the kept object it is (kept from it, or put back from it) */ kept: Record<string, { id: string; name: string }>;
  /** the copy being kept right now, and the latest keep's outcome for each copy */ keeping: string | null; keepError: Record<string, string>;
}
export type KeepOutcome = { ok: true; id: string; name: string; already: boolean; defaulted: boolean } | { ok: false; error: string };
export type PutBackOutcome = 'placed' | 'shelf-full' | 'gone' | 'failed';

export class KeptDesk {
  private st: KeptDeskState = { objects: null, loading: false, error: null, line: null, thumbs: {}, kept: {}, keeping: null, keepError: {} };
  private fns = new Set<() => void>();
  constructor(readonly stage: ReplicaStage) {}
  state = () => this.st;
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  private set(p: Partial<KeptDeskState>) { this.st = { ...this.st, ...p }; for (const f of [...this.fns]) f(); }
  private replicas(): Replica[] { const s = this.stage.state(); return [...(s.stage ? [s.stage] : []), ...s.shelf]; }
  private unmap(keptId: string | null) { this.set({ kept: Object.fromEntries(Object.entries(this.st.kept).filter(([, v]) => keptId !== null && v.id !== keptId)) }); }

  /* ── keeping ── */
  /** Keep a copy on the stage or the shelf. `name` overrides TIA's (or the plain default when she hasn't named it). */
  async keep(replicaId: string, name?: string): Promise<KeepOutcome> {
    const rep = this.replicas().find(r => r.id === replicaId);
    if (!rep) return { ok: false, error: 'That copy isn’t on the stage any more.' };
    const had = this.st.kept[replicaId];
    // v6.8.8.1 C5: scanned after it was kept: Keep now moves the scan into the kept object's folder
    const scan = rep.shape?.phase === 'ready' && rep.shape.scan ? { file: rep.shape.scan, scannedAt: rep.shape.scannedAt } : null;
    if (had && scan) {
      this.set({ keeping: replicaId, keepError: { ...this.st.keepError, [replicaId]: '' } });
      try { await attachKeptShape(had.id, scan); this.stage.shapeKept(replicaId, had.id); this.set({ keeping: null }); if (this.st.objects) void this.refresh(); return { ok: true, id: had.id, name: had.name, already: false, defaulted: false }; }
      catch (e) { this.set({ keeping: null, keepError: { ...this.st.keepError, [replicaId]: errWords(e) } }); return { ok: false, error: errWords(e) }; }
    }
    if (had) return { ok: true, id: had.id, name: had.name, already: true, defaulted: false };
    const typed = name?.replace(/\s+/g, ' ').trim(), chosen = typed || rep.name || defaultObjectName(), defaulted = !typed && !rep.name;
    this.set({ keeping: replicaId, keepError: { ...this.st.keepError, [replicaId]: '' } });
    try {
      // v6.8.8 D1: a kept object keeps its turntable, within the cap (fitKeptViews says what is dropped first)
      const fit = fitKeptViews(rep.front.png.length, turntableViews(rep));
      const object = await keepObject({ name: chosen, notes: rep.notes ?? '', front: png(rep.front.png), views: fit.views.map(v => ({ png: png(v.png), over: v.over })), shape: scan });
      if (scan) this.stage.shapeKept(replicaId, object.id);   // the file moved on the Mac: the stage draws it from the kept object
      if (fit.dropped) this.set({ line: `Kept with ${1 + fit.views.length} of its ${1 + fit.views.length + fit.dropped} views: the rest were over the size limit for one object.` });
      this.set({ keeping: null, kept: { ...this.st.kept, [replicaId]: { id: object.id, name: object.name } } });
      if (rep.name !== object.name) this.stage.setName(replicaId, object.name);
      if (this.st.objects) void this.refresh();
      return { ok: true, id: object.id, name: object.name, already: false, defaulted };
    } catch (e) {
      this.set({ keeping: null, keepError: { ...this.st.keepError, [replicaId]: errWords(e) } });
      return { ok: false, error: errWords(e) };
    }
  }
  /** Change the name a kept copy is kept under. */
  async rename(replicaId: string, name: string): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
    const had = this.st.kept[replicaId];
    if (!had) return { ok: false, error: 'That copy isn’t kept yet.' };
    try {
      const o = await updateKeptObject(had.id, { name });
      this.set({ kept: { ...this.st.kept, [replicaId]: { id: o.id, name: o.name } }, keepError: { ...this.st.keepError, [replicaId]: '' } });
      this.stage.setName(replicaId, o.name);
      if (this.st.objects) void this.refresh();
      return { ok: true, name: o.name };
    } catch (e) { this.set({ keepError: { ...this.st.keepError, [replicaId]: errWords(e) } }); return { ok: false, error: errWords(e) }; }
  }

  /* ── the drawer ── */
  async refresh(withThumbs = false): Promise<void> {
    this.set({ loading: true });
    try {
      const objects = await listKeptObjects();
      this.set({ objects, loading: false, error: null });
      if (withThumbs) await this.loadThumbs();
    } catch (e) { this.set({ loading: false, error: errWords(e) }); }
  }
  /** Small pictures for the newest objects (memory only, never cached in the browser's storage). */
  async loadThumbs(): Promise<void> {
    for (const o of (this.st.objects ?? []).slice(0, THUMBS_MAX)) {
      if (this.st.thumbs[o.id]) continue;
      try { const got = await getKeptObject(o.id); if (got) this.set({ thumbs: { ...this.st.thumbs, [o.id]: pngDataUri(await bytes(got.front)) } }); }
      catch { /* no picture for this one: the name and date still show */ }
    }
  }
  /** "Put on the stage": the kept object's pictures, name and notes become a copy on the stage. */
  async putBack(id: string): Promise<{ outcome: PutBackOutcome; name: string | null; error?: string }> {
    let got;
    try { got = await getKeptObject(id); }
    catch (e) { this.set({ line: `Couldn’t get it: ${errWords(e)}` }); return { outcome: 'failed', name: null, error: errWords(e) }; }
    if (!got) { this.set({ line: 'That object isn’t kept any more.' }); void this.refresh(); return { outcome: 'gone', name: null }; }
    const views = await Promise.all(got.views.map(async v => ({ png: await bytes(v.png), over: v.over })));
    const sh = got.object.shape;
    const replicaId = this.stage.addReplica({ front: await bytes(got.front), back: got.back ? await bytes(got.back) : null, views, name: got.object.name, notes: got.object.notes || null, width: got.object.front.width, height: got.object.front.height,
      ...(sh ? { shape: { kept: got.object.id, bytes: sh.bytes, gaussians: sh.gaussians, scannedAt: sh.scannedAt } } : {}) });   // v6.8.8.1 C5
    if (!replicaId) { this.set({ line: SHELF_FULL_LINE }); return { outcome: 'shelf-full', name: got.object.name }; }
    this.set({ line: `${q(got.object.name)} is on the stage.`, kept: { ...this.st.kept, [replicaId]: { id: got.object.id, name: got.object.name } } });
    return { outcome: 'placed', name: got.object.name };
  }
  /** Delete one kept object: the store removes its files, and the answer says what it found. */
  async remove(id: string): Promise<{ ok: boolean; line: string }> {
    const name = this.st.objects?.find(o => o.id === id)?.name ?? Object.values(this.st.kept).find(k => k.id === id)?.name ?? 'That object';
    try {
      const r = await deleteKeptObject(id);
      const line = r.removed ? `Deleted ${q(name)} and its pictures.${leftWords(r.filesLeft)}` : `${q(name)} was already gone.${leftWords(r.filesLeft)}`;
      const thumbs = { ...this.st.thumbs }; delete thumbs[id];
      this.unmap(id); this.set({ line, thumbs });
      await this.refresh();
      return { ok: true, line };
    } catch (e) { const line = `Couldn’t delete ${q(name)}: ${errWords(e)}`; this.set({ line }); return { ok: false, line }; }
  }
  /** "Clear all": every kept object and its files. */
  async clearAll(): Promise<{ ok: boolean; line: string }> {
    try {
      const r = await clearKeptObjects();
      const line = `${r.removed ? `Deleted ${r.removed} kept object${r.removed === 1 ? '' : 's'} and their pictures.` : 'There was nothing kept to delete.'}${leftWords(r.filesLeft)}`;
      this.unmap(null); this.set({ line, thumbs: {} });
      await this.refresh();
      return { ok: true, line };
    } catch (e) { const line = `Couldn’t clear kept objects: ${errWords(e)}`; this.set({ line }); return { ok: false, line }; }
  }

  /* ── the owner's spoken turn (only while the Desk Lab is running) ── */
  /** TIA's line for an object turn, said after the store answered; null when the turn isn't about an object. */
  handleTurn = async (text: string): Promise<{ text: string; reason: string } | null> => {
    const s = this.stage.state();
    const intent = objectIntentOf(text, { replicaExpanded: s.expanded, stageNames: this.replicas().map(r => r.name).filter((n): n is string => !!n) });
    if (!intent) return null;
    if (intent.kind === 'keep') {
      const rep = intent.target === 'named' ? this.replicas().find(r => r.name === intent.name) : s.stage;
      if (!rep) return { text: 'There’s no object on the stage to keep. Lift one first.', reason: 'Keep object: nothing on the stage (host rule).' };
      const r = await this.keep(rep.id);
      if (!r.ok) return { text: `I couldn’t keep it. ${r.error}`, reason: 'Keep object: the store refused (host rule).' };
      if (r.already) return { text: `${q(r.name)} is already kept.`, reason: 'Keep object: already kept (host rule).' };
      return { text: r.defaulted ? `Kept, as ${q(r.name)}. You can change the name under the copy when it’s enlarged.` : `Kept ${q(r.name)}.`, reason: 'Keep object: the store kept it (host rule).' };
    }
    if (intent.kind === 'recall') {
      let found;
      try { found = await findKeptObject(intent.query); }
      catch (e) { return intent.explicit ? { text: `I couldn’t look through your kept objects. ${errWords(e)}`, reason: 'Recall object: the store did not answer (host rule).' } : null; }
      if (!found) return intent.explicit ? { text: `I don’t have a kept object that matches ${q(intent.query)}.`, reason: 'Recall object: no match (host rule).' } : null;
      const copy = this.replicas().find(r => this.st.kept[r.id]?.id === found.object.id);
      if (copy && copy.id === s.stage?.id) return { text: `Your ${found.object.name} is already on the stage.`, reason: 'Recall object: already on the stage (host rule).' };
      if (copy) { this.stage.undock(copy.id); return { text: `Here’s your ${found.object.name}. It’s on the stage.`, reason: 'Recall object: brought back from the shelf (host rule).' }; }
      const r = await this.putBack(found.object.id);
      if (r.outcome === 'placed') return { text: `Here’s your ${found.object.name}. It’s on the stage.`, reason: 'Recall object: put on the stage (host rule).' };
      if (r.outcome === 'shelf-full') return { text: `Your ${found.object.name} is kept, but the shelf is full. Push one away to make room, then ask again.`, reason: 'Recall object: shelf full (host rule).' };
      if (r.outcome === 'gone') return { text: `Your ${found.object.name} isn’t kept any more.`, reason: 'Recall object: gone (host rule).' };
      return { text: `I couldn’t bring it back. ${r.error ?? ''}`.trim(), reason: 'Recall object: the store refused (host rule).' };
    }
    // forget: the copy on the stage (the enlarged one when it is enlarged)
    const rep = s.stage;
    if (!rep) return { text: 'There’s no object on the stage to forget.', reason: 'Forget object: nothing on the stage (host rule).' };
    const k = this.st.kept[rep.id];
    if (!k) { this.stage.dismiss(rep.id); return { text: 'That copy isn’t kept, so I let it go. Nothing was deleted.', reason: 'Forget object: never kept, dismissed (host rule).' }; }
    const r = await this.remove(k.id);
    if (!r.ok) return { text: r.line, reason: 'Forget object: the store refused (host rule).' };
    this.stage.dismiss(rep.id);
    return { text: `${r.line} The copy is gone from the stage.`, reason: 'Forget object: deleted from the store (host rule).' };
  };
}

const desks = new WeakMap<ReplicaStage, KeptDesk>();
export function keptDeskFor(stage: ReplicaStage): KeptDesk { let d = desks.get(stage); if (!d) desks.set(stage, d = new KeptDesk(stage)); return d; }
