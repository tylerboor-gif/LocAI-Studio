// v6.8.7.3 D2 "Seeing it" — TAI Activity → TAI memory, mounted against the real launcher memory store: each memory's
// tier in plain words (You told TAI / Known / Noticed · fades ⟨date⟩), the "TAI learned" log with why and when it fades,
// the list's tier chips, past conversations with their date and a delete each, and "Forget everything TAI noticed" behind a
// confirm that calls the route only when confirmed. No approval prompt anywhere. $0, loopback only, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiMemoryPanel, fadeDate } from '../../src/components/TaiMemoryPanel';
import { MemoryTuning } from '../../src/components/insights/InsightsLab';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, memoryList } from '../../src/utils/tai/memory/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const paths: string[] = [];
const toLauncher = ((input: string, init?: RequestInit) => { paths.push(String(input)); return fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init); }) as typeof fetch;
setNativeTransportForTests(toLauncher); setMemoryTransportForTests(toLauncher);
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 200 && !f(); i++) await settle(25); assert.ok(f(), label); };
const C = { claim: undefined as never, evidence: 'production-mount' as const };
// v6.8.8.11 s5 (Gate C3): Memory is three views; the log and the habits are pills under Past conversations.
const openTab = async (r: TestRenderer.ReactTestRenderer, label: string) => { await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && text(n) === label)[0]!.props.onClick(); }); };

try {
  await provesAsync({ ...C, id: 'v6873.d2.memory_screen_tiers_log_episodes_forget', sourceRef: 'TaiMemoryPanel → memory/client → /tai/memory/{list,learned,remove,forget-noticed} → createMemoryStore' }, async () => {
    // One memory of each tier, written the way production writes them, and one past conversation.
    const store = tai.memory() as { put: (m: Record<string, unknown>, o?: Record<string, unknown>) => { memory: { id: string; expiresAt: number | null } } };
    store.put({ text: 'The studio door code is on the whiteboard.', kind: 'fact', source: 'owner', sourceRefs: [] });
    store.put({ text: 'The owner mixes in Logic Pro.', kind: 'fact', source: 'imported', sourceRefs: ['browser:memory.md#1'] }, { by: 'import' });
    const noticed = store.put({ text: 'The owner is on the 16 GB MacBook Pro.', kind: 'fact', source: 'tai-noticed', category: 'about-you', subject: 'Mac memory', why: 'You mentioned it in conversation on 2026-11-13: a fact about you.', sourceRefs: ['turn:u1'] }, { by: 'noticer', turnRef: 'u1' }).memory;
    const startedAt = new Date(2026, 10, 6, 15, 0).getTime();
    const episode = store.put({ text: 'Talked through the projector for the desk: decided on a short-throw model, ceiling mount left open.', kind: 'episode', source: 'tai-noticed', createdAt: startedAt, why: 'A summary of a past conversation.', sourceRefs: ['transcript:s-projector'], importKey: 'episode:s-projector' }, { by: 'noticer' }).memory;
    assert.ok(noticed.expiresAt, 'a noticed memory fades');

    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiMemoryPanel />); });
    await until(() => r.root.findAll(n => n.props['data-memory-list']).length > 0, 'panel read');
    const press = async (attr: string, value: string) => { await act(async () => { r.root.findAll(n => n.type === 'button' && n.props[attr] === value)[0]!.props.onClick(); }); };
    const panel = () => text(r.root.findAll(n => n.props['data-tai-memory'])[0]);
    const row = (re: RegExp) => r.root.findAll(n => typeof n.type === 'string' && n.props['data-memory'] && re.test(text(n)))[0];
    const tierOf = (re: RegExp) => text(row(re).findAll(n => typeof n.type === 'string' && n.props['data-memory-tier-label'])[0]);

    // Tiers in plain words in the main list; the fade date is the memory's own expiry.
    assert.equal(tierOf(/door code/), 'You told TIA');
    assert.equal(tierOf(/Logic Pro/), 'Known');
    assert.equal(tierOf(/16 GB/), `Noticed · fades ${fadeDate(noticed.expiresAt!)}`);
    assert.ok(!/approve/i.test(panel()), 'no approval prompt anywhere');
    const mainList = () => text(r.root.findAll(n => typeof n.type === 'string' && n.props['data-memory-list'])[0]);
    assert.ok(!/projector/.test(mainList()), 'a past conversation is not mixed into the remembered list');

    // Past conversations: their own tab, with the date and the summary, and a delete each.
    await openTab(r, 'Past conversations');
    const episodes = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-episode']);
    assert.equal(episodes().length, 1);
    assert.match(text(episodes()[0]), /short-throw model/);
    assert.match(text(episodes()[0]), new RegExp(String(new Date(startedAt).getDate())));
    assert.equal(episodes()[0].findAll(n => n.type === 'time')[0].props.dateTime, new Date(startedAt).toISOString());

    // The activity log: the noticed entry shows its tier, why it was kept, and when it fades.
    await press('data-chip', 'log');
    const learned = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-learned-entry']);
    const noticedEntry = learned().find(n => /16 GB/.test(text(n)))!;
    assert.ok(noticedEntry, 'the noticed memory is in the log');
    assert.equal(noticedEntry.props['data-tier'], 'noticed');
    assert.match(text(noticedEntry), /Why: You mentioned it in conversation on 2026-11-13/);
    assert.match(text(noticedEntry), new RegExp(`Noticed · fades ${fadeDate(noticed.expiresAt!)}`));

    // The tier chips are on the list itself now: one tier and only that tier.
    await openTab(r, 'What TIA knows');
    await press('data-chip', 'noticed');
    const shown = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-memory']);
    assert.ok(shown().length === 1 && shown().every(n => n.props['data-memory-tier'] === 'noticed'), 'only noticed memories');
    await press('data-chip', 'all');

    // Deleting a past conversation removes it (a delete is a delete).
    await openTab(r, 'Past conversations');
    await press('data-chip', 'episodes');
    await act(async () => { episodes()[0].findByType('button').props.onClick(); });
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-tai-episode-delete'])[0]!.props.onClick(); });
    await until(() => episodes().length === 0, 'episode deleted');
    assert.ok(!(await memoryList({ includeDeleted: true })).some(m => m.id === episode.id && m.text), 'its text is gone');

    // v6.8.8 Gate M (item 2): the button forgets everything TAI picked up by himself — what he noticed, what has since
    // become known, and the conversation summaries — and says how many of each before anything is deleted. A confirm
    // first; Keep them calls nothing; Forget them calls the route. What Ty added and what was imported stay.
    const promoted = store.put({ text: 'The owner tunes the guitar down a half step for every song.', kind: 'fact', source: 'tai-noticed', category: 'preference', subject: 'guitar tuning', sourceRefs: ['turn:u2'] }, { by: 'noticer', turnRef: 'u2' }).memory;
    (tai.memory() as unknown as { noteUse: (ids: string[], o: Record<string, unknown>) => unknown }).noteUse([promoted.id], { reinforce: true, turnRef: 'u3' });
    (tai.memory() as unknown as { noteUse: (ids: string[], o: Record<string, unknown>) => unknown }).noteUse([promoted.id], { reinforce: true, turnRef: 'u4' });
    store.put({ text: 'Planned the shelf layout for the small synths: three shelves, the top one for the drum machine.', kind: 'episode', source: 'tai-noticed', createdAt: startedAt + 86_400_000, why: 'A summary of a past conversation.', sourceRefs: ['transcript:s-shelves'], importKey: 'episode:s-shelves' }, { by: 'noticer' });
    await openTab(r, 'Manage & export');
    const forgetButton = () => r.root.findAll(n => n.type === 'button' && n.props['data-tai-forget-noticed'])[0];
    assert.equal(text(forgetButton()), 'Forget them…'); assert.match(panel(), /Forget everything TIA picked up by herself/, 'the card says what it does');
    const click = async (attr: string) => { await act(async () => { r.root.findAll(n => n.type === 'button' && n.props[attr])[0].props.onClick(); }); };
    await click('data-tai-forget-noticed');
    const confirm = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-forget-confirm']);
    assert.equal(confirm().length, 1, 'a confirm, built from the blocks');
    assert.equal(confirm()[0].props.role, 'alertdialog');
    await until(() => confirm().length === 1 && /1 noticed, 1 now counted as known, and 1 conversation summary\./.test(text(confirm()[0])), 'the confirm counts what it deletes');
    assert.ok(!r.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox').length, 'no raw checkbox');
    await click('data-tai-forget-cancel');
    assert.equal(confirm().length, 0); assert.equal((await memoryList()).filter(m => m.source === 'tai-noticed').length, 3, 'Keep them forgets nothing');
    await click('data-tai-forget-noticed');
    await click('data-tai-forget-go');
    await until(() => /Forgot 3 things TIA had picked up by herself/.test(panel()), 'forgotten');
    const live = await memoryList();
    assert.ok(!live.some(m => m.source === 'tai-noticed'), 'nothing TAI picked up by himself is left: noticed, now known, or a summary');
    assert.ok(live.some(m => /door code/.test(m.text)) && live.some(m => /Logic Pro/.test(m.text)), 'what you added and what was imported stay');
    await act(async () => r.unmount());
  });

  // Checkpoint B: the switch for the memory probe's aging step. It is a shared Toggle in a SettingRow, on by default;
  // turning it off is kept by the launcher's memory store, which then refuses to age even a probe's own memory.
  await provesAsync({ ...C, id: 'v6873.cb.memory_probe_aging_switch', sourceRef: 'Check-up › Lab MemoryTuning → memory/client → /tai/memory/probe-aging → createMemoryStore.setProbeAging / probeExpire' }, async () => {
    const store = tai.memory() as { put: (m: Record<string, unknown>, o?: Record<string, unknown>) => { memory: { id: string } }; status: () => { probeAging: boolean }; probeExpire: (id: string) => { expired: boolean }; get: (id: string) => { deletedAt?: number; text: string } };
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<MemoryTuning />); });
    await until(() => r.root.findAll(n => n.type === 'button' && n.props['data-tai-probe-aging']).length > 0, 'the card read');
    const toggle = () => r.root.findAll(n => n.type === 'button' && n.props['data-tai-probe-aging'])[0];
    assert.equal(toggle().props.role, 'switch'); assert.equal(toggle().props['aria-checked'], true, 'allowed until you turn it off');
    const row = r.root.findAll(n => typeof n.type === 'string' && /(^|\s)ui-card(\s|$)/.test(String(n.props.className ?? '')) && n.findAll(x => x === toggle()).length > 0)[0];
    assert.ok(row.findAll(n => typeof n.type === 'string' && /ui-card-head/.test(String(n.props.className ?? '')) && n.findAll(x => x === toggle()).length > 0).length > 0, 'the switch is on the card\'s title line, beside its label');
    assert.equal(row.findAll(n => typeof n.type === 'string' && /ui-card-text/.test(String(n.props.className ?? ''))).length, 1, 'one line of help');
    assert.match(text(row), /never touch yours/);
    const mine = () => store.put({ text: `A probe line about the cobalt drawer ${Math.random()}.`, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:locai-probe-memory-ui-u1', 'session:locai-probe-memory-ui'] }, { by: 'noticer' }).memory;

    await act(async () => { toggle().props.onClick(); });
    await until(() => store.status().probeAging === false && toggle().props['aria-checked'] === false, 'off is kept by LocAI and shown');
    assert.ok(paths.some(p => p.endsWith('/tai/memory/probe-aging')));
    const a = mine();
    assert.throws(() => store.probeExpire(a.id), (e: Error & { code?: string }) => e.code === 'probe-aging-off');
    assert.equal(store.get(a.id).deletedAt, undefined, 'not aged');

    await act(async () => { toggle().props.onClick(); });
    await until(() => store.status().probeAging === true && toggle().props['aria-checked'] === true, 'on again');
    assert.equal(store.probeExpire(a.id).expired, true);
    await act(async () => r.unmount());
  });
} finally { setNativeTransportForTests(null); setMemoryTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.7.3 D2 TAI memory screen, mounted');
