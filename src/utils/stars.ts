import { idbGet, idbGetAll, idbPut, idbKeys, idbAtomicUpdate } from './idb';
import { notifyCollectionsChanged } from './collections';
export const FAVORITES_COLL_ID = 'favorites';
export const FAVORITES_COLL_NAME = 'Favorites';
export function favoriteMembership(collections: string[], starred: boolean): string[] {
  const result = new Set(collections);
  if (starred) result.add(FAVORITES_COLL_ID); else result.delete(FAVORITES_COLL_ID);
  return [...result];
}
export async function ensureFavoritesCollection(): Promise<void> {
  const raw = await idbGet('coll:favorites');
  let old: Record<string, unknown> = {}; try { if (typeof raw === 'string' && raw) old=JSON.parse(raw); } catch { /* repair malformed system definition */ }
  if (old.system && old.name === FAVORITES_COLL_NAME) return;
  await idbPut('coll:favorites', JSON.stringify({ ...old, id: FAVORITES_COLL_ID, name: FAVORITES_COLL_NAME, createdAt: old.createdAt ?? Date.now(), system: true }));
  notifyCollectionsChanged();
}
export async function isStarred(id: string): Promise<boolean> {
  const raw = await idbGet(`star:${id}`);
  return typeof raw === 'string' && !!raw;
}
async function setStarredCore(id: string, starred: boolean, collections?: string[]): Promise<void> {
  await ensureFavoritesCollection();
  await idbAtomicUpdate([`meta:${id}`,`star:${id}`], values => {
    const raw=values[`meta:${id}`];const changes:Record<string,string|null>={[`star:${id}`]:starred?JSON.stringify({id,starredAt:Date.now()}):null};
    if(typeof raw==='string'&&raw){const meta=JSON.parse(raw);meta.collections=favoriteMembership(collections??meta.collections??[],starred);changes[`meta:${id}`]=JSON.stringify(meta);}
    return changes;
  });
  notifyCollectionsChanged();
}
/** Legacy reconciliation preserves favorites represented by either old store. */
async function listStarredCore(): Promise<Set<string>> {
  await ensureFavoritesCollection();
  const starred = new Set((await idbKeys('star:')).map(k => k.slice(5)));
  for (const row of await idbGetAll('meta:')) {
    if (typeof row.value !== 'string') continue;
    let meta; try { meta = JSON.parse(row.value); } catch { continue; }
    if (!meta.id) continue;
    const member = (meta.collections ?? []).includes(FAVORITES_COLL_ID);
    if (member && !starred.has(meta.id)) {
      await idbPut(`star:${meta.id}`, JSON.stringify({ id: meta.id, starredAt: Date.now() }));
      starred.add(meta.id);
    } else if (starred.has(meta.id) && !member) {
      meta.collections = favoriteMembership(meta.collections ?? [], true);
      await idbPut(`meta:${meta.id}`, JSON.stringify(meta));
    }
  }
  return starred;
}
let pending = Promise.resolve();
function serialized<T>(run:()=>Promise<T>):Promise<T>{const task=pending.then(run);pending=task.then(()=>{},()=>{});return task;}
export function listStarredIds():Promise<Set<string>>{return serialized(listStarredCore);}
export function setStarred(id:string,starred:boolean,collections?:string[]):Promise<void>{return serialized(()=>setStarredCore(id,starred,collections));}
export function toggleFavorite(id: string, _preferredCollectionId?: string | null): Promise<{ starred: boolean }> {
  const task = pending.then(async () => {
    const starred = !(await isStarred(id));
    await setStarredCore(id, starred);
    return { starred };
  });
  pending = task.then(() => {}, () => {});
  return task;
}
