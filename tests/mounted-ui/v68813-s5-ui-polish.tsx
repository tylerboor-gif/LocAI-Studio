// v6.8.8.13 session 5, Gate C (C1, C2, C3, C5), mounted. (C1) System & Remote: the real TaiAppHost's page: the four short cards flow in one
// column of their own beside remote access, and no stylesheet places them by row. (C2) Apple on its own waits under "More brains".
// (C3) Her stage has no "Companion" title; every other page of hers has its title; the greeting and the page's name for a screen reader
// stay. (C5) New models shows in the open only what is not wired in yet; the rest is one closed line. Stand-ins: a fetch that answers the
// launcher's home and vault reads, made-up keys and one made-up list entry. No model, no provider, no layout or pixels claimed. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TestRenderer from 'react-test-renderer';
import { TestLab } from '../../src/pages/TestLab';
import TaiAppHost from '../../src/components/TaiAppHost';
import { StudioPageHeader } from '../../src/components/StudioRail';
import { BannerSlot } from '../../src/components/TipsSlot';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { TIA_PAGES } from '../../src/utils/tai/hostBridge';
import { RECENTLY_ADDED, intakeStage, recordProvenMessage, __resetIntakeForTests, type IntakeModel } from '../../src/utils/modelIntake';
import { __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { idbPutStrict } from '../../src/utils/idb';
import { saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { setApiKey } from '../../src/hooks/useStorage';
import { EYEBROW_LINES, greetingFor } from '../../src/utils/welcomeLines';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const path = String(input).replace(/^\/launcher/, '').split('?')[0];
  if (path === '/tai/local/status') return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true }, health: null });
  if (path === '/tai/home/status') return Response.json({ mode: 'auto', startsHere: true, holder: 'window', windows: 1, home: { state: 'off', pid: null }, last: null });
  if (path === '/vault/status') return Response.json({ available: false, signingMode: null, selfSigned: false, providers: {}, code: 'not-built', reason: 'LocAI Vault is not built yet.' });
  return Response.json({ error: 'No launcher and no provider in this test' }, { status: 503 });
}) as typeof fetch;

const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 150 && !ok(); i++) await settle(20); assert.ok(ok(), what); };
const q = <T extends Element = HTMLElement>(h: ParentNode, sel: string) => h.querySelector(sel) as T | null;
const has = (h: ParentNode, sel: string) => !!h.querySelector(sel);   // never hand a DOM node to assert
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, `${what} is there`); await act(async () => { (el as HTMLElement).click(); }); await settle(30); };
const ready = () => idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
const mount = async (el: () => React.ReactElement, body: (host: HTMLElement) => Promise<void>) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try { await act(async () => root.render(el())); await settle(150); await body(host); }
  finally { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-popover').forEach(p => p.remove()); }
};

/* ── C1 ── */
/** Every style rule of every stylesheet, with the at-rules around it. */
type Rule = { file: string; at: string[]; selector: string; body: string };
const rules = (): Rule[] => readdirSync('src/styles').filter(f => f.endsWith('.css')).flatMap(file => {
  const css = readFileSync(`src/styles/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), out: Rule[] = [], open: string[] = [];
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') { open.push(css.slice(from, i).split(';').at(-1)!.trim()); from = i + 1; }
    else if (css[i] === '}') { const selector = open.pop() ?? '', body = css.slice(from, i).trim(); if (!selector.startsWith('@') && !body.includes('}')) out.push({ file, at: [...open], selector, body }); from = i + 1; }
  }
  return out;
});
const NATIVE = /ttune-native|data-tai-native-side|data-tai-readiness|data-tai-vision-preferences|data-tai-remote-access|data-native-capabilities/;

await provesAsync({ ...C, id: 'v68813.s5.c1.the_four_short_cards_share_one_column_beside_remote_access', sourceRef: 'TaiAppHost native={...}: div[data-tai-native-side]' }, async () => {
  localStorage.clear(); setApiKey('sk-made-up-xai-0123456789'); await ready();
  await mount(() => <><BannerSlot /><TestLab view="tai-native" active hostedTai onNavigate={async () => {}} /><TaiAppHost route="hub-test-lab" onNavigate={async () => {}} /></>, async () => {
    const side = () => q(document, '[data-tai-native-side]');
    await until(() => !!side() && has(side()!, '[data-tai-home]') && has(side()!, '[data-vault-keys]'), 'System & Remote and its cards');
    const page = side()!.parentElement!;
    assert.equal(page.className, 'ttune-native');
    const kids = [...page.children];
    assert.equal(kids.length, 3, `the column, remote access, her senses: ${kids.map(k => k.tagName + '.' + k.className).join(' | ')}`);
    assert.equal(kids[0] === side(), true, 'the column comes first');
    assert.equal(kids[1]!.matches('[data-tai-remote-access]'), true, 'remote access is its only neighbour');
    assert.equal(kids[2]!.matches('[data-native-capabilities]'), true, 'her senses under both');
    const inside = [...side()!.children];
    const short = ['[data-tai-readiness-home]', '[data-tai-home]', '[data-vault-keys]', '[data-tai-vision-preferences]'];
    assert.equal(inside.length, 4, 'four cards in the column');
    short.forEach((sel, i) => assert.equal(inside[i]!.matches(sel) || has(inside[i]!, sel), true, `${sel} is number ${i + 1} in the column`));
  });
});

provesStatic({ claim: undefined as never, id: 'v68813.s5.c1.nothing_on_that_page_is_placed_by_a_row', sourceRef: 'styles/98-v68811-tia-pages.css .ttune-native, .ttune-native-side' }, () => {
  const native = rules().filter(r => NATIVE.test(r.selector));
  assert.ok(native.length >= 5, 'the page\'s rules are found');
  for (const r of native) assert.doesNotMatch(r.body, /grid-template-rows|grid-template-areas|grid-area|grid-row|\bspan\b|grid-auto-rows/, `${r.file}: ${r.selector} { ${r.body} }`);
  const of = (selector: string) => native.filter(r => r.selector === selector);
  const side = of('.ttune-native-side'); assert.equal(side.length, 1);
  assert.match(side[0]!.body, /display:\s*flex/); assert.match(side[0]!.body, /flex-direction:\s*column/);
  assert.match(of('.ttune-native-side > div')[0]!.body, /grid-template-columns:\s*minmax\(0,\s*1fr\)/, 'a card grid inside the column is one card wide');
  const wide = of('.tai-workspace .ttune-native').filter(r => r.at.some(a => /@container tai-page \(min-width: 1040px\)/.test(a)));
  assert.equal(wide.length, 1); assert.match(wide[0]!.body, /grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(0,\s*1\.6fr\)/); assert.match(wide[0]!.body, /align-items:\s*start/);
  assert.match(of('.ttune-native > [data-native-capabilities]')[0]!.body, /grid-column:\s*1 \/ -1/);
});

/* ── C2 ── */
const companion = async (body: (rail: HTMLElement) => Promise<void>) => {
  await ready();
  const rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(rail, usage);
  try { await mount(() => <><BannerSlot /><TestLab view="tai-companion" active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => {}} /></>, () => body(rail)); }
  finally { rail.remove(); usage.remove(); }
};
const cardIds = (rail: HTMLElement) => [...rail.querySelectorAll('[data-tai-model-card]')].map(c => c.getAttribute('data-tai-model-card')!);
const AWAY = ['apple-intelligence', 'macgpt'];

await provesAsync({ ...C, id: 'v68813.s5.c2.apple_on_its_own_waits_under_more_brains_and_follows_the_cloud_cards', sourceRef: 'TaiConversation MORE_BRAINS, [data-tai-more-brains]' }, async () => {
  localStorage.clear(); saveTaiTransportPreference('qwen-apple');
  await companion(async rail => {
    const pill = () => q<HTMLButtonElement>(rail, '[data-tai-more-brains]')!;
    const before = cardIds(rail);
    assert.equal(pill().getAttribute('aria-expanded'), 'false'); assert.equal(pill().disabled, false);
    for (const id of AWAY) assert.ok(!before.includes(id), `${id} is put away`);
    for (const id of ['qwen-apple', 'paid-apple', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid']) assert.ok(before.includes(id), `${id} is out`);
    await click(pill(), 'More brains');
    assert.deepEqual(cardIds(rail), [...before, ...AWAY], 'both, after the cloud cards');
    await click(pill(), 'More brains again'); assert.deepEqual(cardIds(rail), before);
  });
  saveTaiTransportPreference('apple-intelligence');
  await companion(async rail => {
    const pill = q<HTMLButtonElement>(rail, '[data-tai-more-brains]')!;
    assert.equal(pill.getAttribute('aria-expanded'), 'true', 'the picked one is never hidden'); assert.equal(pill.disabled, true);
    assert.deepEqual(cardIds(rail).slice(-2), AWAY);
    assert.equal(q(rail, '[data-tai-model-card="apple-intelligence"] [role="radio"]')!.getAttribute('aria-checked'), 'true', 'and shown as picked');
  });
  saveTaiTransportPreference('qwen-apple');
});

/* ── C3 ── */
await provesAsync({ ...C, id: 'v68813.s5.c3.her_stage_has_no_companion_title_and_keeps_its_greeting_and_its_name', sourceRef: 'StudioRail.StudioPageHeader (surfaceKey === TIA_HOME); TestLabShell aria-label' }, async () => {
  localStorage.clear(); await ready();
  await mount(() => <><StudioPageHeader space="TIA" page="Companion" surfaceKey="tia-companion" /><TestLab view="tai-companion" active onNavigate={async () => {}} /></>, async host => {
    const head = q(host, '.studio-pagehead')!;
    await until(() => has(head, '.test-lab-greeting'), 'the greeting is published in the head');
    assert.equal(head.querySelectorAll('h1, h2, h3, [role="heading"]').length, 0, 'no heading');
    assert.doesNotMatch(head.textContent!, /Companion/, 'nor the word anywhere in the head');
    const hello = q(head, '.studio-pagehead-row .test-lab-greeting .test-lab-hello')!.textContent!;
    assert.ok([greetingFor(new Date()), ...EYEBROW_LINES].includes(hello), `the greeting: ${hello}`);
    assert.equal(has(head, '.test-lab-greeting time'), true, 'with its date');
    assert.equal(q(host, 'section.test-lab')!.getAttribute('aria-label'), 'TIA Companion', 'a screen reader still has the page\'s name');
  });
});

await provesAsync({ ...C, id: 'v68813.s5.c3.every_other_page_of_hers_shows_its_title', sourceRef: 'StudioRail.StudioPageHeader over hostBridge TIA_PAGES' }, async () => {
  const others = TIA_PAGES.filter(p => p.page !== 'tia-companion');
  assert.equal(others.length, TIA_PAGES.length - 1); assert.ok(others.some(p => p.page === 'tia-today'));
  for (const p of others) await mount(() => <StudioPageHeader space="TIA" page={p.label} surfaceKey={p.page} />, async host => {
    assert.equal(q(host, '.studio-pagehead-row > h1.studio-pagetitle')?.textContent, p.label, p.page);
  });
});

/* ── C5 ── */
type N = TestRenderer.ReactTestInstance; type R = TestRenderer.ReactTestRenderer;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const attr = (r: R | N, a: string) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && n.props[a] !== undefined);
const cards = (n: N) => attr(n, 'data-discovery').filter(c => c.type === 'article');
const keys = (n: N) => cards(n).map(c => c.props['data-discovery']);
const open = (r: R) => attr(r, 'data-nm-recent-open');
const done = (r: R) => attr(r, 'data-nm-recent-done')[0]!;
const foldBody = (r: R) => done(r).findAll(n => n.type === 'div' && n.props.className === 'ui-disclosure-body')[0]!;
const foldButton = (r: R) => done(r).findAll(n => n.type === 'button' && /ui-disclosure-button/.test(String(n.props.className)))[0]!;
const press = async (n: N) => { await act(async () => { n.props.onClick(); }); await settle(30); };
const page = async (body: (r: R) => Promise<void>) => {
  let r!: R; await act(async () => { r = TestRenderer.create(<NewModelsSpace />); }); await settle(30);
  try { await body(r); } finally { await act(async () => r.unmount()); }
};
const FOUR = ['anthropic:claude-fable-5-2', 'openai:gpt-6.1-terra', 'gemini:gemini-4-carbon', 'gemini:gemini-4-hydrogen'];
const MADE_UP = 'openai:gpt-9-made-up';
const list = RECENTLY_ADDED as Array<IntakeModel & { label: string }>;
const fresh = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); localStorage.clear(); };

await provesAsync({ ...C, id: 'v68813.s5.c5.what_is_wired_in_is_one_closed_line', sourceRef: 'NewModelsSpace recentOpen / recentDone, Disclosure [data-nm-recent-done]' }, async () => {
  fresh();
  await page(async r => {
    assert.equal(attr(r, 'data-nm-recent').length, 1);
    assert.equal(open(r).length, 0, 'nothing left to wire in: no open grid');
    assert.equal(r.root.findAll(n => n.type === 'h3' && textOf(n) === 'Recently added').length, 0, 'and no heading over nothing');
    assert.equal(textOf(foldButton(r)), 'Wired in recently (4)');
    assert.equal(foldButton(r).props['aria-expanded'], false, 'closed');
    assert.equal(foldBody(r).props.hidden, true, 'its cards are out of sight');
    assert.deepEqual(keys(done(r)), FOUR);
    assert.equal(attr(done(r), 'data-nm-select').length, 0, 'nothing to pick in it');
    await press(foldButton(r)); assert.equal(foldButton(r).props['aria-expanded'], true);
    assert.equal(foldBody(r).props.hidden, false);
  });
});

await provesAsync({ ...C, id: 'v68813.s5.c5.what_is_not_wired_in_stands_open_can_be_picked_and_moves_to_the_fold_once_it_is', sourceRef: 'NewModelsSpace recentOpen, readPage on a model change' }, async () => {
  fresh();
  const entry = { provider: 'openai' as const, model: 'gpt-9-made-up', label: 'GPT 9 Made Up' };
  list.push(entry);
  try {
    assert.ok(intakeStage(entry) < 4, 'the made-up one is not wired in');
    await page(async r => {
      assert.equal(open(r).length, 1); assert.deepEqual(keys(open(r)[0]!), [MADE_UP], 'it, and only it, stands open');
      assert.equal(textOf(open(r)[0]!.findAll(n => n.type === 'h3')[0]!), 'Recently added');
      assert.equal(textOf(foldButton(r)), 'Wired in recently (4)'); assert.deepEqual(keys(done(r)), FOUR);
      const pick = () => attr(open(r)[0]!, 'data-nm-select')[0]!;
      assert.equal(pick().props['aria-pressed'], false);
      await press(pick());
      assert.equal(pick().props['aria-pressed'], true); assert.match(textOf(attr(r, 'data-nm-selectbar')[0]!), /1 picked/);
      /* Its records arrive: here the same entry now names a model LocAI holds whole. The page reads it again on that model's next change. */
      const whole = { provider: 'anthropic' as const, model: 'claude-sonnet-5-6' };
      assert.ok(intakeStage(whole) >= 4, 'a model that is wired in');
      Object.assign(entry, whole);
      await act(async () => { recordProvenMessage(whole.provider, whole.model); }); await settle(30);
      assert.equal(open(r).length, 0, 'gone from the open grid, with no reload');
      assert.equal(textOf(foldButton(r)), 'Wired in recently (5)'); assert.equal(keys(done(r)).at(-1), 'anthropic:claude-sonnet-5-6');
    });
  } finally { list.splice(list.indexOf(entry), 1); fresh(); }
  assert.equal(list.length, 4, 'the made-up entry is removed again');
});

finishEvidenceSuite('v6.8.8.13 s5 C1, C2, C3, C5: System & Remote, More brains, no Companion title, New models');
