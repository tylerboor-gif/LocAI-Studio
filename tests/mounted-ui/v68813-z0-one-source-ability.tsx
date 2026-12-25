// v6.8.8.13 Gate Z.0.2 (Ty, 12-25), mounted on the real Abilities page (TaiCapabilitiesWorkspace over the real capability resolver):
// one ability reads LocAI's source, "Read LocAI's source code" (her locai_code tool), under Mac & files. The older card-asked
// "Read LocAI’s own source" is not declared, not listed and not runnable, and a switch saved for it changes nothing. No launcher,
// no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { PHRASE } from '../../src/utils/tai/capabilities/capabilityList';
import { dispatchCapability, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { capabilityOptedIn, resetShortcutPrefsForTests, setCapabilityAsksFirst, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => Response.json({ error: 'No launcher in this test' }, { status: 503 })) as typeof fetch;

const OLD = 'retrieval.locai-source', NAMES_SOURCE = /LocAI(?:['’]s)?(?: own)? source/gi;
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 300 && !f(); i++) await settle(20); assert.ok(f(), label); };
const qa = (sel: string, w: ParentNode = document) => [...w.querySelectorAll(sel)] as HTMLElement[];

/** Every room of the page in turn: the rows that name LocAI's source (by room and group) and how often the page's words do. */
async function sweep() {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<TaiCapabilitiesWorkspace first="permissions" />)); await settle(100);
  try {
    await until(() => !!host.querySelector('[data-tai-permission-groups] [data-tai-capability]'), 'the rows are on the page');
    const rows: string[] = [], words: Record<string, number> = {}; let oldRows = 0;
    for (const label of ['Permissions & Sources', 'Hands & Guardrails', 'Automations & Retention', 'Overview']) {
      const tab = qa('.tai-ability-tabs [role="tab"]', host).find(t => t.textContent === label); assert.ok(tab, label);
      await act(async () => { tab.click(); }); await settle(60);
      const advanced = host.querySelector('[data-tai-advanced-toggle]') as HTMLElement | null;
      if (advanced) { await act(async () => { advanced.click(); }); await settle(); }
      words[label] = (host.textContent!.match(NAMES_SOURCE) ?? []).length;
      oldRows += qa(`[data-tai-capability="${OLD}"]`, host).length;
      for (const r of qa('[data-tai-capability]', host)) if (r.textContent!.match(NAMES_SOURCE))
        rows.push(`${label} | ${r.closest<HTMLElement>('[data-tai-ability-group]')?.dataset.taiAbilityGroup} | ${r.dataset.taiCapability}`);
      if (label === 'Permissions & Sources') {
        const group = (id: string) => host.querySelector(`[data-tai-ability-group="${id}"]`)!;
        assert.equal(group('files').querySelector('h3')!.textContent, 'Mac & files'); assert.equal(group('web').querySelector('h3')!.textContent, 'Web & browser');
        assert.equal((group('web').textContent!.match(NAMES_SOURCE) ?? []).length, 0, 'none under Web & browser');
        assert.ok(group('files').querySelector('[data-tai-capability="locai.code.read"]')!.textContent!.includes("Read LocAI's source code"));
      }
    }
    return { rows, words, oldRows };
  } finally { await act(async () => root.unmount()); host.remove(); qa('.ui-popover-layer').forEach(e => e.remove()); }
}
/* Overview's one mention is no ability: it is the list of what the cloud-may-see switches cover ("LocAI's own source code", sourcePolicy.ts). */
const ONE = { rows: ['Permissions & Sources | files | locai.code.read'], words: { 'Permissions & Sources': 1, 'Hands & Guardrails': 0, 'Automations & Retention': 0, Overview: 1 }, oldRows: 0 };
const fresh = () => { localStorage.clear(); resetShortcutPrefsForTests(); resetDispatcherForTests(); };

await provesAsync({ ...C, id: 'v68813.z0.source.one_row_in_abilities_names_locais_source_and_it_is_under_mac_and_files', sourceRef: 'TaiCapabilitiesWorkspace → TaiCapabilitiesView abilityPlaceOf; capabilities/declared.ts locai.code.read' }, async () => {
  fresh();
  assert.ok(!DECLARED_CAPABILITIES.some(c => c.id === OLD)); assert.equal(OLD in PHRASE, false);
  assert.deepEqual(DECLARED_CAPABILITIES.filter(c => `${c.title}`.match(NAMES_SOURCE)).map(c => c.id), ['locai.code.read']);
  assert.deepEqual(await sweep(), ONE);
});

await provesAsync({ ...C, id: 'v68813.z0.source.the_old_id_is_unknown_and_a_switch_saved_for_it_changes_nothing', sourceRef: 'capabilities/dispatch.ts dispatchCapability (unknown id); shortcutPrefs.ts saved switch lists' }, async () => {
  for (const [what, save] of [['nothing saved', () => {}], ['saved on, asks first', () => { setCapabilitySwitch(OLD, true); setCapabilityAsksFirst(OLD, true); }], ['saved off', () => setCapabilitySwitch(OLD, false)]] as const) {
    fresh(); save();
    let ran = 0, asked = 0;
    for (const requestedBy of ['conductor', 'owner-intent'] as const) {
      const out = await dispatchCapability({ id: OLD, args: { tool: 'locai_source_search' }, requestedBy, exec: async () => { ran++; return { value: 'x' }; }, approve: async () => { asked++; return { approved: true }; } });
      assert.equal(out.status, 'refused', what); assert.match(out.reason, /TIA has no capability called retrieval\.locai-source/, what);
    }
    assert.deepEqual([ran, asked], [0, 0], `${what}: nothing run, no card`);
    assert.equal(capabilityOptedIn('locai.code.read'), false, `${what}: the old switch does not turn her tool on`);
    assert.deepEqual(await sweep(), ONE, what);
  }
});
finishEvidenceSuite('v6.8.8.13 Gate Z.0.2, mounted: one ability reads LocAI’s source');
