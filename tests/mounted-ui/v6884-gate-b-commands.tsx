// v6.8.8.4 Gate B (6): the rail's "Commands & examples" block is one line and a "Commands" pill. The pill opens a popover with
// "Refresh destination names" and the list the composer's "/" menu shows (COMMANDS); picking a command fills the composer and
// closes the popover; nothing is sent, opened or navigated. The real LabComposerHelp against a fake composer model (the
// composer's own "/" menu is covered by the composer's tests). No pixels claimed. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LabComposerHelp } from '../../src/components/LabComposer';
import { COMMANDS } from '../../src/utils/testLab/commands';
import type { LabComposerModel } from '../../src/utils/testLab/useLabComposer';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

await provesAsync({ claim: 'v6884.gate_b' as never, id: 'v6884.b6.commands_are_one_line_and_a_pill_that_opens_the_list', evidence: ['production-mount', 'production-behavior'], sourceRef: 'LabComposer.tsx LabComposerHelp (Button ref, Popover) ← TaiAppHost rail Tools slot' }, async () => {
  const picked: string[] = []; let refreshed = 0, sent = 0;
  const m = { busy: false, select: (c: string) => { picked.push(c); }, refresh: async () => { refreshed++; }, send: () => { sent++; }, submit: () => { sent++; } } as unknown as LabComposerModel;
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<LabComposerHelp m={m} />)); await settle();
    const help = host.querySelector('[data-tl-command-help]')!;
    assert.ok(help, 'the block is there');
    assert.equal(help.querySelectorAll('p').length, 1, 'one line of words'); assert.match(help.querySelector('p')!.textContent ?? '', /“\/”|\//, 'it names the "/" menu');
    assert.ok(host.querySelector('h3') === null, 'no "Commands & examples" heading');
    assert.equal(help.querySelectorAll('button').length, 1, 'one control: the pill'); assert.equal(help.querySelectorAll('[data-tl-command]').length, 0, 'the list is not on the page');
    const pill = host.querySelector<HTMLButtonElement>('[data-tl-commands-open]')!;
    assert.equal(pill.textContent, 'Commands'); assert.equal(pill.getAttribute('aria-expanded'), 'false'); assert.equal(pill.getAttribute('aria-haspopup'), 'dialog');
    assert.ok(document.querySelector('[data-tl-command-popover]') === null, 'closed until pressed');

    // the pill opens the popover: the refresh button and every command, in the composer's own order
    await act(async () => pill.click()); await settle();
    const pop = document.querySelector<HTMLElement>('[data-tl-command-popover]')!;
    assert.ok(pop, 'the popover opens'); assert.equal(pop.getAttribute('role'), 'dialog'); assert.equal(pop.getAttribute('aria-label'), 'Composer commands'); assert.equal(pill.getAttribute('aria-expanded'), 'true');
    assert.ok(COMMANDS.length > 5, 'there is a real list');
    assert.deepEqual([...pop.querySelectorAll<HTMLElement>('[data-tl-command]')].map(b => b.dataset.tlCommand), COMMANDS.map(c => c.command), 'every command, once, in order');
    const first = pop.querySelector<HTMLElement>('[data-tl-command]')!;
    assert.ok(first.textContent!.includes(COMMANDS[0]!.command) && first.textContent!.includes(COMMANDS[0]!.description), 'a command shows what it does');
    const withAlias = COMMANDS.find(c => c.aliases.length);
    if (withAlias) assert.match(pop.querySelector(`[data-tl-command="${withAlias.command}"]`)!.textContent ?? '', new RegExp(`also ${withAlias.aliases[0]!}`), 'an alias is said');
    assert.equal(pop.querySelector('[data-tl-command-refresh]')!.textContent, 'Refresh destination names');

    // refresh calls the model's refresh and leaves the popover open
    await act(async () => pop.querySelector<HTMLButtonElement>('[data-tl-command-refresh]')!.click()); await settle();
    assert.equal(refreshed, 1); assert.ok(document.querySelector('[data-tl-command-popover]'), 'refreshing does not close the list');

    // picking fills the composer through m.select and closes; nothing is sent
    const target = COMMANDS[2]!;
    await act(async () => document.querySelector<HTMLButtonElement>(`[data-tl-command="${target.command}"]`)!.click()); await settle();
    assert.deepEqual(picked, [target.command], 'the composer was given the command');
    assert.ok(document.querySelector('[data-tl-command-popover]') === null, 'the popover closed'); assert.equal(pill.getAttribute('aria-expanded'), 'false');
    assert.equal(sent, 0, 'nothing was sent');   // (focus returning to the pill is not checked: this DOM stand-in has no focus)

    // Escape closes without picking; a busy composer cannot refresh
    await act(async () => pill.click()); await settle();
    const box = document.querySelector('[data-tl-command-popover]')!;
    await act(async () => { (box as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(box).find(k => k.startsWith('__reactProps'))!]!.onKeyDown!({ key: 'Escape', stopPropagation() {} }); }); await settle();
    assert.ok(document.querySelector('[data-tl-command-popover]') === null, 'Escape closes it'); assert.deepEqual(picked, [target.command]);
    const busy = { ...m, busy: true } as unknown as LabComposerModel;
    await act(async () => root.render(<LabComposerHelp m={busy} />)); await settle();
    await act(async () => host.querySelector<HTMLButtonElement>('[data-tl-commands-open]')!.click()); await settle();
    assert.equal(document.querySelector<HTMLButtonElement>('[data-tl-command-refresh]')!.disabled, true, 'refresh waits while the composer is busy');
  } finally { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-popover-layer').forEach(n => n.remove()); }
});

finishEvidenceSuite('v6.8.8.4 Gate B (6): the commands are one line and a pill; the popover lists every command, picking fills the composer and closes, refresh is inside (no pixels claimed)');
