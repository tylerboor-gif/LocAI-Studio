// v6.8.6.5 Gate 6 — the Shelf screen: preview before anything is read, reasons for what is left out, then add, index,
// pause and remove from shared blocks. The real launcher Shelf on a temporary folder of synthetic files. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import TestRenderer, { act } from 'react-test-renderer';
import { createShelf } from '../../scripts/tai-store/shelf.mjs';
import { setShelfTransportForTests, shelfSources } from '../../src/utils/knowing/shelf';
import { TaiShelfPanel } from '../../src/components/TaiShelfPanel';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const base = mkdtempSync(join(tmpdir(), 'locai-shelf-ui-'));
const root = join(base, 'Docs');
mkdirSync(join(root, '.git'), { recursive: true });
writeFileSync(join(root, 'plan.md'), 'The garden plan: tulips in October.');
writeFileSync(join(root, 'id_rsa'), 'fixture');
writeFileSync(join(root, '.git', 'HEAD'), 'ref');
/* v6.8.8 Gate 0: the drive check stands in, as the location rule does, so this tests the Shelf the same way on a Mac (where the real check fails closed without LocAI Senses). */ const launcher = createShelf({ dir: join(base, 'state'), locationPolicy: () => null, volumeCheck: async () => ({ verdict: 'local', detail: 'An internal drive.' }) });
const posts: Array<[string, unknown]> = [];
setShelfTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  if (init?.method === 'POST') posts.push([String(input), JSON.parse(String(init.body))]);
  const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
  let code = 0, body: unknown = null;
  await launcher.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
  return new Response(JSON.stringify(body), { status: code || 404 });
}) as typeof fetch);
const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 60) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

await provesAsync({ claim: 'v6865.shelf', id: 'v6865.g6.screen_previews_then_adds_pauses_removes', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiShelfPanel → knowing/shelf → launcher shelf.mjs' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<TaiShelfPanel />); }); await settle();
  const button = (label: RegExp) => r.root.findAll(n => n.type === 'button' && label.test(text(n)))[0];
  const field = r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === 'Folder path')[0];
  await act(async () => { field.props.onChange({ target: { value: root } }); });
  await act(async () => { button(/^Preview$/).props.onClick(); }); await settle();
  const preview = r.root.findAll(n => n.props['data-shelf-preview'] !== undefined && typeof n.type === 'string')[0];
  assert.ok(preview, 'the preview is shown before anything is added');
  assert.match(text(preview), /Will be read1 files/);
  assert.match(text(preview), /Looks like a credential or secret: 1/); assert.match(text(preview), /Version-control data: 1/);
  assert.match(text(preview), /no list can catch every secret/);
  assert.equal((await shelfSources()).length, 0, 'nothing indexed by a preview');
  await act(async () => { button(/Add to Shelf and index/).props.onClick(); }); await settle(200);
  const card = () => r.root.findAll(n => n.props['data-shelf-folder'] !== undefined && typeof n.type === 'string')[0];
  assert.ok(card()); assert.match(text(card()), /Documents indexed1/);
  await act(async () => { button(/^Pause$/).props.onClick(); }); await settle();
  assert.match(text(card()), /Paused · not indexed and not read/);
  await act(async () => { button(/^Remove$/).props.onClick(); }); await settle(150);
  assert.equal(r.root.findAll(n => n.props['data-shelf-folder'] !== undefined && typeof n.type === 'string').length, 0);
  assert.match(text(r.root), /out of TIA's reach/);
  assert.equal(r.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox').length + r.root.findAll(n => n.type === 'select').length, 0, 'shared blocks only');
  await act(async () => { r.unmount(); });
});

/* v6.9 S1 (C2): the two switches for his phone. */
await provesAsync({ claim: 'v6865.shelf', id: 'v69.s1.shelf_screen_two_phone_switches_start_off_and_show_what_the_launcher_answers', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiShelfPanel ON_PHONE → knowing/shelf setShelfPhone → shelf.mjs setPhone' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<TaiShelfPanel />); }); await settle();
  const card = (k: string) => r.root.findAll(n => n.props['data-shelf-phone-card'] === k)[0];
  const toggle = (k: string) => r.root.findAll(n => n.type === 'button' && n.props['data-shelf-phone-toggle'] === k)[0];
  const shown = () => ['pictures', 'spotlight'].map(k => [toggle(k).props['aria-checked'], /(On|Off)/.exec(text(card(k)))?.[1]]);
  assert.deepEqual(shown(), [[false, 'Off'], [false, 'Off']]);
  posts.length = 0;
  await act(async () => { toggle('pictures').props.onClick(); }); await settle();
  assert.deepEqual(posts, [['/launcher/tai/shelf/phone', { pictures: true }]]);
  assert.deepEqual(shown(), [[true, 'On'], [false, 'Off']]);
  assert.deepEqual(launcher.phone(), { pictures: true, spotlight: false });
  // A phone turns it off while the page is open; the next press shows what the launcher holds.
  launcher.setPhone({ pictures: false }, { from: 'phone' });
  posts.length = 0;
  await act(async () => { toggle('spotlight').props.onClick(); }); await settle();
  assert.deepEqual(posts, [['/launcher/tai/shelf/phone', { spotlight: true }]]);
  assert.deepEqual(shown(), [[false, 'Off'], [true, 'On']]);
  await act(async () => { r.unmount(); });
});

rmSync(base, { recursive: true, force: true });
finishEvidenceSuite('v6.8.6.5 Gate 6 — Shelf screen (mounted)');
