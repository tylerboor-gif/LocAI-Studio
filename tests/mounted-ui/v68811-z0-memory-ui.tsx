// v6.8.8.11 Gate Z.0, mounted: TIA › Memory against the REAL launcher memory store. Something is open to read from the start and
// stays open as the list changes; what LocAI verified she did is a receipt behind its own chip; Confirm stands only on a link he
// has not confirmed; the Briefing Card has its own pane with her note as one line under it; a past conversation is open from the
// start and exports itself while Activity keeps it, else its summary. No model, no Mac, no network beyond loopback. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer, request } from 'node:http';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiMemoryPanel, exportConversation, isReceipt } from '../../src/components/TaiMemoryPanel';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setMemoryTransportForTests, memoryList, briefingGet, handoverPut, handoverGet } from '../../src/utils/tai/memory/client';
import { setActivityTransportForTests, activityAppend, activityEvent } from '../../src/utils/tai/activity/client';
import { saveTaiTranscript, type TaiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { newTaiSession, type TaiSessionV1, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiMemory } from '../../src/utils/tai/contracts';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 300 && !f(); i++) await settle(20); assert.ok(f(), label); };
const q = (sel: string, w: ParentNode = document) => w.querySelector(sel) as HTMLElement | null, qa = (sel: string, w: ParentNode = document) => [...w.querySelectorAll(sel)] as HTMLElement[];
const has = (sel: string, w: ParentNode = document) => !!w.querySelector(sel);   // never hand a DOM node to assert: a failure would print the whole document
const click = async (el: Element | null | undefined, what = 'the control') => { assert.ok(el, `${what} is there`); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const reactProps = (el: Element) => (el as unknown as Record<string, any>)[Object.keys(el).find(x => x.startsWith('__reactProps$'))!];
const type = async (el: Element | null, value: string) => { assert.ok(el); await act(async () => { reactProps(el).onChange({ target: { value } }); }); };
const submit = async (el: Element | null) => { const f = el!.closest('form')!; await act(async () => { reactProps(f).onSubmit({ preventDefault() {} }); }); await settle(); };
const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiMemoryPanel />); });
  await until(() => has('[data-memory-list]', host), 'the memory page was read');
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); qa('.ui-popover-layer').forEach(e => e.remove()); } };
};

/* ───────── the real launcher memory and activity stores, over loopback ───────── */
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; try { if (!(await tai.handle(url, req, json, res))) json(404, {}); } catch (e) { json(500, { error: (e as Error).message }); } });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const paths: string[] = [];
const toLauncher = ((input: string, init?: RequestInit) => { paths.push(`${init?.method ?? 'GET'} ${String(input).replace('/launcher/tai/memory/', '')}`); return new Promise<Response>((res, rej) => {
  const rq = request(new URL(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`)), { method: init?.method ?? 'GET', headers: init?.headers as Record<string, string> }, x => { const b: Buffer[] = []; x.on('data', d => b.push(d)); x.on('end', () => res(new Response(Buffer.concat(b), { status: x.statusCode, headers: { 'Content-Type': 'application/json' } }))); });
  rq.on('error', rej); if (init?.body) rq.write(String(init.body)); rq.end(); }); }) as typeof fetch;
setMemoryTransportForTests(toLauncher); setActivityTransportForTests(toLauncher); setNativeTransportForTests(toLauncher);
setSleepTransportForTests((async () => Response.json({}, { status: 404 })) as typeof fetch);
globalThis.fetch = (async () => Response.json({}, { status: 404 })) as typeof fetch;

type Put = { put: (m: Record<string, unknown>, o?: Record<string, unknown>) => { memory: { id: string } } };
const store = tai.memory() as unknown as Put;
const put = (text: string, o: Record<string, unknown> = {}, by?: string) => store.put({ text, kind: 'fact', source: 'owner', sourceRefs: [], ...o }, by ? { by, turnRef: 'u1' } : undefined).memory.id;
const jar = put('The preserving jars are on the kitchen shelf.', { labels: ['pantry'] });
const mac = put('The owner is on the sixteen gigabyte MacBook.', { source: 'tai-noticed', category: 'about-you', labels: ['computer'], sourceRefs: ['turn:u2'] }, 'noticer');
// Two she learned that share two topics: LocAI links them itself.
const PAIR = ['mixing', 'studio'];
const logic = put('Mixing happens in Logic Pro on the laptop.', { source: 'tai-learned', labels: PAIR }, 'tai');
const speakers = put('The studio monitors are a pair of small speakers.', { source: 'tai-learned', labels: PAIR }, 'tai');
const chair = put('The drum stool squeaks.', { labels: ['drums'] });
// A receipt, written the way the verifier writes one: after a verified Activity entry. Its topics are the kind that crowded his.
const entry = await activityAppend({ id: 'act-z0-receipt-1', capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran', outcome: 'completed' } as never);
await activityEvent(entry.id, 'verification', { outcome: 'verified', reason: 'found' });
const receipt = put('Added the Leaf appointment to the calendar.', { kind: 'event', source: 'tai-verified', labels: ['past', 'action'], sourceRefs: [`activity:${entry.id}`] }, 'verifier');
// Two past conversations: one Activity still keeps, one it no longer does.
const now = Date.now();
const talk = put('Talked through the projector: decided on a short throw.', { kind: 'episode', source: 'tai-noticed', subject: 'Projector', labels: ['projector'], createdAt: Date.UTC(2026, 3, 6, 15), sourceRefs: ['transcript:tai-kept'] }, 'noticer');
const old = put('Planned the shelf layout for the small synths.', { kind: 'episode', source: 'tai-noticed', subject: 'Shelves', createdAt: Date.UTC(2026, 2, 2, 12), sourceRefs: ['transcript:tai-gone'] }, 'noticer');
await handoverPut({ schema: 'locai-tai-handover/1', writtenAt: now - 60_000, by: 'template', sections: { about: [{ text: 'Keeps a tidy desk.' }], inProgress: [], lately: [] } });
const turns = [{ id: 'p1', role: 'user', source: 'typed', recognizedOn: 'none', text: 'Which projector should go on the desk?', status: 'final', startedAt: now, updatedAt: now, revisions: 0 }] as TaiTurnV1[];
await saveTaiTranscript({ ...newTaiSession({ sessionId: 'tai-kept', mode: 'qwen-apple', at: now }), turns, state: 'stopped' } as TaiSessionV1);

const live = async () => (await memoryList()).filter(x => x.kind !== 'episode');
const byId = async (id: string) => (await live()).find(x => x.id === id)!;
const rows = (h: ParentNode) => qa('[data-memory-list] [data-memory]', h).map(r => r.dataset.memory!);
const opened = (h: ParentNode) => q('[data-tai-memory-inspector]', h)?.dataset.taiMemoryInspector;
const insp = (h: ParentNode) => q('[data-tai-memory-inspector]', h)!;
const chip = (h: ParentNode, id: string) => q(`[data-chip="${id}"]`, h);
const chipCount = (h: ParentNode, id: string) => Number(q('.ui-chip-count', chip(h, id)!)!.textContent);
const pick = async (h: ParentNode, id: string) => click(q(`[data-memory="${id}"] button`, h), `the row ${id}`);
const topic = (h: ParentNode, t: string) => q(`[data-tai-topic="${t}"]`, h);
const search = async (h: ParentNode, text: string) => { const f = q('input[aria-label="Search TIA memory"]', h)!; await type(f, text); await submit(f); };
const firstIsOpen = (h: ParentNode, what: string) => {
  assert.ok(rows(h).length > 0, `${what}: something is listed`);
  assert.equal(opened(h), rows(h)[0], `${what}: the first of what is listed is open`);
  assert.equal(q(`[data-memory="${rows(h)[0]}"] button`, h)!.getAttribute('aria-current'), 'true', `${what}: and marked in the list`);
  assert.equal(has('[data-tai-memory-none]', h), false, `${what}: no empty inspector`);
};

try {
  await provesAsync({ ...C, id: 'v68811.z0.mem.something_is_open_from_the_start_and_stays_open_as_the_list_changes', sourceRef: 'TaiMemoryPanel picked/shown, pick, nextAfter' }, async () => {
    const m = await mount();
    try {
      await until(() => opened(m.host) !== undefined, 'the inspector');
      firstIsOpen(m.host, 'on load');
      assert.doesNotMatch(q('[data-tai-memory-pane]', m.host)!.textContent!, /Nothing here|opens here/);
      // a filter that hides the open one
      await pick(m.host, chair); await click(chip(m.host, 'noticed'));
      assert.deepEqual(rows(m.host), [mac]); firstIsOpen(m.host, 'after a chip');
      await click(chip(m.host, 'all'));
      // a topic that hides it
      await pick(m.host, chair); await click(topic(m.host, 'mixing'));
      assert.equal(rows(m.host).includes(chair), false); firstIsOpen(m.host, 'after a topic');
      await click(topic(m.host, 'mixing'));
      // a search that hides it
      await pick(m.host, chair); await search(m.host, 'preserving jars'); await until(() => !rows(m.host).includes(chair) && rows(m.host).includes(jar), 'found');
      firstIsOpen(m.host, 'after a search');
      await search(m.host, '');
      // a link to one the list is not showing now: the list shows it again and opens it
      await click(topic(m.host, 'mixing')); await pick(m.host, logic);
      assert.ok((await byId(logic)).relatedIds!.includes(speakers), 'LocAI linked the two');
      await click(q('[data-tai-link-open]', insp(m.host))); await click(q(`[data-tai-link-add="${jar}"]`, m.host));
      await until(() => has(`[data-tai-link="${jar}"]`, insp(m.host)), 'linked to one outside the topic');
      assert.equal(rows(m.host).includes(jar), false, 'hidden by the topic');
      await click(q(`[data-tai-link="${jar}"] .tmem-link`, insp(m.host)));
      assert.equal(opened(m.host), jar); assert.ok(rows(m.host).includes(jar), 'listed again');
      assert.equal(topic(m.host, 'mixing')!.getAttribute('aria-pressed'), 'false');
      // Delete: the neighbour opens, the next one, or the one before when the last goes
      const before = rows(m.host);
      const gone = before[1]!, words = (await byId(gone)).text;
      await pick(m.host, gone);
      await click(q('[data-tai-memory-delete]', insp(m.host)));
      await until(() => !rows(m.host).includes(gone), 'deleted');
      assert.equal(opened(m.host), before[2], 'the one after it opens');
      assert.equal((await memoryList({ includeDeleted: true })).some(x => x.text === words), false);
      const left = rows(m.host);
      await pick(m.host, left.at(-1)!); await click(q('[data-tai-memory-delete]', insp(m.host)));
      await until(() => !rows(m.host).includes(left.at(-1)!), 'the last one deleted');
      assert.equal(opened(m.host), left.at(-2), 'the one before it opens');
    } finally { await m.unmount(); }
  });

  // Whatever the deletes above took, the pair LocAI linked, a plain memory and the receipt are made again for what follows.
  const have = new Set((await live()).map(x => x.id));
  const a = have.has(logic) && have.has(speakers) ? logic : put('The vocal mixing chain starts with a high pass filter.', { source: 'tai-learned', labels: ['vocals', 'chain'] }, 'tai');
  const b = a === logic ? speakers : put('A compressor follows on the vocal chain.', { source: 'tai-learned', labels: ['vocals', 'chain'] }, 'tai');
  const receiptNow = have.has(receipt) ? receipt : put('Added the Leaf appointment to the calendar.', { kind: 'event', source: 'tai-verified', labels: ['past', 'action'], sourceRefs: [`activity:${entry.id}`] }, 'verifier');
  const plain = put('The owner likes the desk lamp warm and low.', { labels: ['lamp'] });

  await provesAsync({ ...C, id: 'v68811.z0.mem.receipts_are_behind_their_own_chip_and_out_of_the_list_the_topics_and_the_counts', sourceRef: 'TaiMemoryPanel isReceipt, shownMemories, chips, topicsOf(personal), found receipts' }, async () => {
    const m = await mount();
    try {
      const all = await live(), mine = all.filter(x => !isReceipt(x)), receipts = all.filter(isReceipt);
      assert.deepEqual(receipts.map(x => x.id), [receiptNow]);
      assert.deepEqual([...rows(m.host)].sort(), mine.map(x => x.id).sort(), 'All holds his memories only');
      assert.equal(chipCount(m.host, 'all'), mine.length);
      assert.equal(chipCount(m.host, 'pinned'), mine.filter(x => x.pinnedToBriefing).length);
      for (const t of ['core', 'known', 'noticed']) assert.equal(chipCount(m.host, t), mine.filter(x => (x.tier ?? 'known') === t).length, `${t}: receipts not counted`);
      assert.equal(chipCount(m.host, 'receipts'), 1);
      for (const t of ['past', 'action']) assert.equal(has(`[data-tai-topic="${t}"]`, m.host), false, `no #${t} in the topic pills`);
      const kpi = q('[data-tai-memory-kpi="live"]', m.host)!.textContent!;
      assert.match(kpi, new RegExp(`Remembered\\s*${mine.length}`)); assert.match(kpi, /1 receipt kept apart/);

      await click(chip(m.host, 'receipts'));
      assert.deepEqual(rows(m.host), [receiptNow]); firstIsOpen(m.host, 'on the receipts');
      assert.ok(has('[data-tai-memory-receipts]', m.host), 'says what they are'); assert.ok(has('[data-tai-memory-verified]', m.host));
      assert.equal(has('[data-tai-topic-filter]', m.host), false, 'no topic pills there');
      assert.equal(has('[data-tai-memory-pin]', insp(m.host)), false, 'no Pin button on a receipt');
      assert.equal(has('[data-tai-memory-edit]', insp(m.host)), false);
      assert.ok(has('[data-tai-memory-delete]', insp(m.host)));

      await click(chip(m.host, 'all')); await search(m.host, 'Leaf appointment');
      await until(() => has('[data-tai-found-receipts]', m.host), 'the search offers the receipt it matched');
      assert.equal(rows(m.host).includes(receiptNow), false, 'but does not mix it in');
      assert.match(q('[data-tai-found-receipts]', m.host)!.textContent!, /^1 receipt matches too$/);
      await click(q('[data-tai-found-receipts]', m.host));
      assert.deepEqual(rows(m.host), [receiptNow]); assert.equal(chip(m.host, 'receipts')!.getAttribute('aria-pressed') ?? chip(m.host, 'receipts')!.getAttribute('aria-checked'), 'true');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v68811.z0.mem.confirm_stands_only_on_a_link_he_has_not_confirmed_and_unlink_always', sourceRef: 'TaiMemoryPanel inspector confirmedIds → /tai/memory/{list,links} → createMemoryStore confirmedTo' }, async () => {
    let m = await mount();
    try {
      const link = (to: string) => q(`[data-tai-link="${to}"]`, insp(m.host))!;
      const asks = (to: string, what: string) => { assert.ok(has(`[data-tai-link-confirm="${to}"]`, link(to)), `${what}: Confirm`); assert.equal(has('[data-tai-link-confirmed]', link(to)), false, what); assert.ok(has(`[data-tai-link-remove="${to}"]`, link(to)), `${what}: Unlink`); };
      const settled = (to: string, what: string) => { assert.equal(has(`[data-tai-link-confirm="${to}"]`, link(to)), false, `${what}: no Confirm`); assert.equal(q(`[data-tai-link-confirmed="${to}"]`, link(to))!.textContent, 'Confirmed', what); assert.ok(has(`[data-tai-link-remove="${to}"]`, link(to)), `${what}: Unlink stays`); };
      await pick(m.host, a); asks(b, 'the link LocAI made');
      paths.length = 0; await click(q(`[data-tai-link-confirm="${b}"]`, insp(m.host)));
      await until(() => has(`[data-tai-link-confirmed="${b}"]`, insp(m.host)), 'confirmed'); assert.ok(paths.includes('POST links'));
      settled(b, 'after confirming');
      await pick(m.host, b); settled(a, 'seen from the other side');
      await pick(m.host, plain); await click(q('[data-tai-link-open]', insp(m.host))); await click(q(`[data-tai-link-add="${a}"]`, m.host));
      await until(() => has(`[data-tai-link="${a}"]`, insp(m.host)), 'added'); settled(a, 'one he added');
      await m.unmount(); m = await mount();
      await pick(m.host, a); settled(b, 'after a reload'); settled(plain, 'after a reload, the added one');
      await click(q(`[data-tai-link-remove="${plain}"]`, insp(m.host)));
      await until(() => !has(`[data-tai-link="${plain}"]`, insp(m.host)), 'unlinked');
      assert.equal(((await byId(a)).confirmedIds ?? []).includes(plain), false);
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v68811.z0.mem.the_briefing_card_has_its_own_pane_and_her_note_is_one_line_under_it', sourceRef: 'TaiMemoryPanel .tmem-brief → TaiBriefingCard handover, rewrite → DetailPill TaiHandoverNote' }, async () => {
    const m = await mount();
    try {
      const card = () => q('.tmem-brief [data-tai-briefing]', m.host)!, open = () => q('[data-tai-memory-view="knows"]', m.host)!.getAttribute('data-briefing-open');
      assert.equal(qa('[data-tai-briefing]', m.host).length, 1, 'exactly one briefing in the page');
      assert.equal(has('.tmem-pane [data-tai-briefing]', m.host), false, 'not inside the inspector');
      assert.ok(q('[data-tai-memory-inspector]', m.host) && card(), 'the inspector and the card together');
      // what he told her is on the card already; the pin is what marks its line, so the card must follow it both ways
      const line = () => q(`[data-tai-briefing-line="memory:${plain}"]`, card()), marked = () => /Pinned memory/.test(line()?.textContent ?? '');
      const onCard = async () => (await briefingGet())!.sections.core.some(l => l.key === `memory:${plain}` && l.pinnedMemory === true);
      await pick(m.host, plain); assert.equal(marked(), false);
      await click(q('[data-tai-memory-pin]', insp(m.host))); await until(marked, 'pinned: the card says so'); assert.equal(await onCard(), true);
      await click(q('[data-tai-memory-pin]', insp(m.host))); await until(() => !marked(), 'unpinned: the card follows'); assert.equal(await onCard(), false);

      assert.equal(has('[data-tai-handover]'), false, 'the note\'s own list is not stacked under the card');
      assert.ok(has('[data-tai-briefing-handover] [data-tai-handover-open]', card()));
      await click(q('[data-tai-handover-open] .ui-detail-pill', card()));
      await until(() => has('.ui-popover [data-tai-handover]'), 'the pill opens it');
      assert.match(q('.ui-popover [data-tai-handover]')!.textContent!, /Keeps a tidy desk\./);
      await click(q('.ui-popover [aria-label*="Close"]'), 'Close'); assert.equal(has('[data-tai-handover]'), false);

      const before = (await handoverGet())!.writtenAt; paths.length = 0;
      await click(q('[data-tai-briefing-rewrite]', card()));
      await until(() => q('[data-tai-briefing-said]', card())?.textContent === 'Rewritten.', 'Rewrite now rewrites');
      assert.ok(paths.includes('POST handover'), paths.join(', ')); assert.ok((await handoverGet())!.writtenAt > before, 'a new note is kept');

      const toggle = () => q('[data-tai-briefing-toggle]', m.host)!;
      assert.equal(open(), 'no'); assert.equal(toggle().getAttribute('aria-pressed'), 'false');
      await click(toggle()); assert.equal(open(), 'yes'); assert.equal(toggle().getAttribute('aria-pressed'), 'true');
      await pick(m.host, a); assert.equal(open(), 'no', 'picking a memory gives the inspector its place back');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v68811.z0.mem.export_on_a_past_conversation_is_the_conversation_else_its_summary', sourceRef: 'TaiMemoryPanel exportConversation, transcriptIdOf → transcriptStore, transcriptExport' }, async () => {
    const episode = (await memoryList()).find(x => x.id === talk)!;
    const record = { version: 1, retainedAt: 1, rawAudioPersisted: false, session: { sessionId: 'tai-kept' } } as unknown as TaiTranscriptRecord;
    const asked: string[] = [], saved: Array<[string, unknown]> = [];
    const deps = (load: (id: string) => Promise<TaiTranscriptRecord | null>) => ({ load: (id: string) => { asked.push(id); return load(id); }, save: (r: TaiTranscriptRecord, f: 'json' | 'md') => { saved.push([f, r]); }, saveSummary: (name: string, data: unknown) => { saved.push([name, data]); } });
    assert.equal(await exportConversation(episode, deps(async () => record)), 'transcript');
    assert.deepEqual(asked, ['tai-kept']); assert.deepEqual(saved, [['json', record]], 'the conversation itself, and nothing else');
    for (const [why, load] of [['not kept any more', async () => null], ['unreadable', async () => { throw new Error('broken'); }]] as const) {
      saved.length = 0;
      assert.equal(await exportConversation(episode, deps(load)), 'summary', why);
      assert.equal(saved.length, 1); const [name, data] = saved[0] as [string, any];
      assert.equal(name, 'tai-conversation-summary-2026-04-06.json', 'named for the day of the conversation');
      assert.equal(data.format, 'locai-tai-conversation-summary'); assert.equal(data.summary.id, talk); assert.equal(data.summary.title, 'Projector'); assert.equal(data.summary.text, episode.text);
      assert.deepEqual(data.summary.labels, ['projector']); assert.deepEqual(data.summary.sourceRefs, ['transcript:tai-kept']);
    }
    saved.length = 0; asked.length = 0;
    assert.equal(await exportConversation({ ...episode, sourceRefs: [] } as TaiMemory, deps(async () => record)), 'summary', 'no transcript named');
    assert.deepEqual(asked, []);
  });

  await provesAsync({ ...C, id: 'v68811.z0.mem.past_conversations_open_the_first_and_export_says_which_beside_the_log_and_habits', sourceRef: 'TaiMemoryPanel conversations view, data-tai-episode-export, .tmem-aside' }, async () => {
    const m = await mount();
    const make = document.createElement.bind(document), blobs: Blob[] = [], files: string[] = [];
    const urls = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    try {
      await click(qa('.tmem-tabs [role="tab"]', m.host).find(t => t.textContent === 'Past conversations'));
      const listed = () => qa('[data-tai-episode]', m.host).map(e => e.dataset.taiEpisode!), openId = () => q('[data-tai-episode-open]', m.host)?.dataset.taiEpisodeOpen;
      assert.deepEqual(listed(), [talk, old], 'newest first'); assert.equal(openId(), talk, 'the first summary is open on load');
      assert.equal(q(`[data-tai-episode="${talk}"] button`, m.host)!.getAttribute('aria-current'), 'true');
      assert.ok(has('.tmem-aside [data-tai-learned]', m.host), 'the Activity log stands beside it');

      document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = make(tag, o); if (tag === 'a') (el as HTMLAnchorElement).click = () => { files.push((el as HTMLAnchorElement).download); }; return el; }) as typeof document.createElement;
      URL.createObjectURL = ((b: Blob) => { blobs.push(b); return 'blob:made-up'; }) as typeof URL.createObjectURL; URL.revokeObjectURL = () => undefined;
      const said = () => q('[data-tai-memory-note]', m.host)?.textContent ?? '';
      await click(q('[data-tai-episode-export]', m.host)); await until(() => files.length === 1 && /whole conversation/.test(said()), 'exported, and says it is the conversation');
      assert.equal(files[0], 'tai-tai-kept.json');
      const whole = JSON.parse(await blobs[0]!.text());
      assert.equal(whole.format, 'locai-tai-transcript'); assert.equal(whole.record.session.turns[0].text, 'Which projector should go on the desk?');

      await click(q(`[data-tai-episode="${old}"] button`, m.host)); assert.equal(openId(), old);
      await click(q('[data-tai-episode-export]', m.host)); await until(() => files.length === 2 && /Exported its summary/.test(said()), 'says it is the summary');
      assert.equal(files[1], 'tai-conversation-summary-2026-03-02.json');
      const summary = JSON.parse(await blobs[1]!.text());
      assert.equal(summary.format, 'locai-tai-conversation-summary'); assert.equal(summary.summary.id, old);

      // a search that hides the open one opens the first of what is left
      await type(q('input[aria-label="Search past conversations"]', m.host), 'projector'); await settle();
      assert.deepEqual(listed(), [talk]); assert.equal(openId(), talk);
      await click(chip(m.host, 'habits')); assert.ok(has('.tmem-aside [data-tai-habits]', m.host), 'Working habits in the same pane');
      assert.equal(openId(), talk, 'the summary stays open');
    } finally { document.createElement = make; URL.createObjectURL = urls.create; URL.revokeObjectURL = urls.revoke; await m.unmount(); }
  });
} finally { setMemoryTransportForTests(null); setActivityTransportForTests(null); setNativeTransportForTests(null); setSleepTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }
finishEvidenceSuite('v6.8.8.11 Gate Z.0, mounted: the memory page: something always open, receipts apart, Confirm, the card, conversations');
