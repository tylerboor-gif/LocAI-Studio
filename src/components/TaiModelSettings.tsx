/**
 * v6.8.5.2 Gate C (#60/#69) — the selected TAI model card's settings, in the settings rail. Only controls the exact model,
 * runtime and transport accept are adjustable (modelConfig.ts); everything else is stated with its true state. Generation
 * settings are not TIA's personality and carry no LocAI authority. Turn settings apply from the next owner turn; session
 * settings show as pending while a session runs and apply only when a new session is started by the owner.
 */
import { subscribeRealtimePrefs, realtimePrefsRevision } from '../utils/tai/realtimePrefs';   // v6.8.8.10 s3
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  MODEL_CARDS, modelCardFor, liveCardFor, controlOffWhy, SECTION_LABEL, DEFAULT_VALUES, cardForMode, controlsFor, configReceipt, saveModelSection, restoreSectionDefaults,
  modelConfigValues, loadModelConfig, subscribeModelConfig, modelConfigVersion, appleGuardrailSupport, subscribeModelCapabilities, modelCapabilitiesVersion,
  type TaiConfigSection, type TaiConfigValues, type TaiControl, type TaiFact,
} from '../utils/tai/modelConfig';
import type { TaiSessionMode } from '../utils/tai/sessionProtocol';
import { AppleCloudSettings, MacGptSettings } from './TaiCloudLanes';
import { Button, Segmented, Toggle } from './ui';
import { LOCAL_BRAIN_OPTIONS, loadLocalBrainPreference, saveLocalBrainPreference, subscribeLocalBrain, localBrainRevision } from '../utils/tai/localBrain';
import { appleContextBasis } from '../utils/tai/appleContext';
import { accentOfCard } from '../utils/tai/brainAccent';
import { DEEP_BRAIN_SENTENCE } from '../utils/tai/brains/deepBrainNames';
import { CLOUD_OPTIONS, localOptions, lastDeepNow, loadDeepBrain, loadDeepBrainChoice, saveDeepBrain, subscribeDeepBrain, subscribeDeepNow, deepBrainRevision, type DeepBrainChoice } from '../utils/tai/brains/deepSeat';
import { cloudProReadiness, CLOUD_PRO_RECIPE } from '../utils/tai/brains/cloudPro';
import { listensLabel, listensLine, localListensOn, onLocalListens, seatHears, setLocalListens } from '../utils/tai/heard';   // v6.8.8.9 s8 (A7)
import { localToolsLabel, localToolsLine, onQwenTools, qwenToolsOn, setQwenTools, readLocalSeatStatus } from '../utils/tai/brains/localSeat';
import { localLabelOf, seatedLocalModel, seatedName, LOCAL_MODEL_PROFILES, failedStartOf, localFailureLine, localStartLineOf, localStartRevision, subscribeLocalStart, type LocalFailedStart } from '../utils/tai/localModels';   // v6.8.8.9 s4 (G4); s1 Gate C (C2); s5 (0.2)
import { subscribeCloudPrefs, cloudPrefsRevision } from '../utils/tai/cloudPrefs';
import { TaiPaidCloudSettings } from './TaiPaidCloudSettings';
import { subscribePaidChoice, paidChoiceRevision } from '../utils/tai/brains/paidChoice';

/** The nearest allowed step (the store refuses anything off-step rather than rounding it silently). */
const snap = (c: { min: number; step: number }, x: number) => Number((Math.round((x - c.min) / c.step) * c.step + c.min).toFixed(4));
const STATE_LABEL: Record<TaiFact['state'], string> = { fixed: 'Fixed', unwired: 'Not wired here', unsupported: 'Unsupported', 'sdk-dependent': 'Depends on this Mac' };
const fmt = (c: TaiControl, v: unknown) => v === null ? ('nullLabel' in c && c.nullLabel) || 'Default' : c.kind === 'choice' ? c.options.find(o => o.value === v)?.label ?? String(v) : `${v}${c.kind === 'number' && c.unit ? ` ${c.unit}` : ''}`;

export function TaiModelSettings({ mode, live, startedWith }: { mode: TaiSessionMode; live: boolean; startedWith?: TaiConfigValues | null }) {
  useSyncExternalStore(subscribeModelConfig, modelConfigVersion);
  useSyncExternalStore(subscribeRealtimePrefs, realtimePrefsRevision, realtimePrefsRevision);   // v6.8.8.10 s3: the Live and Grok cards say what his switches allow
  useSyncExternalStore(subscribeModelCapabilities, modelCapabilitiesVersion);
  useSyncExternalStore(subscribeDeepBrain, deepBrainRevision);
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision);   // v6.8.8.7 s4 (P1): the paid card selected or left
  const cardId = cardForMode(mode), found = MODEL_CARDS.find(c => c.id === cardId), card = found ? liveCardFor(modelCardFor(found, loadDeepBrain()), modelConfigValues()) : undefined;   // v6.8.8.2 U5; v6.8.8.10 s3 (A3): a Gemini card as its chosen model reads
  const [error, setError] = useState('');
  if (!card) return <section className="taui-model-settings" data-tai-model-settings="none"><p className="tai-fine">{mode === 'text' ? 'Notes only: no model, nothing to configure.' : 'Rehearsal: fixture dialogue, nothing to configure.'}</p></section>;
  const values = modelConfigValues(), restored = loadModelConfig().restored;
  /* RESUME_AFTER_G2 G2b item 4 [T]: Apple's parameters for Apple; Qwen's only while the Qwen card is the selected one. TIA
     (Qwen + Apple) shows Apple's, and says where Qwen's are; the stored values are the same either way. */
  /* v6.8.8.9 s2 (E2): the Qwen card is retired, so its parameters are here, on the Apple + deep brain card, while Deep brain is
     the model on this Mac (they apply whenever Qwen answers). */
  const sections = card.id === 'qwen-apple' && loadDeepBrain() !== 'qwen' ? card.sections.filter(x => x !== 'qwen') : card.sections;
  const set = <S extends TaiConfigSection>(section: S, key: string, value: unknown) => {
    try { saveModelSection(section, { ...values[section], [key]: value } as TaiConfigValues[S]); setError(''); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  /* v6.8.8.6 Gate R (Ty, 12-05: "no strays, no orphaned text"): the section has its own heading, and the model's facts
     line is the description under it, not a paragraph floating above the controls. */
  return <section className="taui-model-settings" data-tai-model-settings={card.id} data-provider={accentOfCard(card.id) /* v6.8.8.9 s2 (E4): the brain in the seat's tint */} aria-label={`${card.title} settings`}>
    <h4 className="taui-open-head" id={`tai-params-${card.id}`}>{card.title} · parameters</h4>
    <p className="tai-fine taui-model-facts"><strong>{card.residency}</strong> · {card.egress} · {card.model}. {card.note}</p>
    {/* v6.8.8.7 s4 (P1): the paid model's own settings first, under the list only while its card is selected. */}
    {card.id === 'paid-apple' && <TaiPaidCloudSettings />}
    {sections.map(section => <SectionControls key={section} section={section} values={values} live={live} startedWith={startedWith ?? null} onSet={(k, v) => set(section, k, v)} onRestore={() => { try { restoreSectionDefaults(section); setError(''); } catch (e) { setError(String(e)); } }} multiple={sections.length > 1} />)}
    {sections.length < card.sections.length && <p className="tai-fine" data-tai-qwen-params-elsewhere>{`${seatedName()}’s parameters show here when Deep brain is set to the model on this Mac; they apply whenever ${seatedName()} answers.`}</p>}
    {!card.sections.length && <p className="tai-fine" data-tai-model-no-controls>No generation settings are adjustable for this model here.</p>}
    {card.facts.length > 0 && <dl className="taui-model-truth" aria-label="Other settings">{card.facts.map(f => <Fact key={f.label} f={f} />)}</dl>}
    {/* v6.8.6 Gate B: TAI's Shortcuts cloud lanes. Apple Cloud is an escalation inside the local modes; MacGPT is its own card. */}
    {card.id === 'macgpt' ? <MacGptSettings /> : card.family !== 'cloud' && card.id !== 'qwen-apple' && card.id !== 'paid-apple' && <AppleCloudSettings />}
    {restored.length > 0 && <p className="tai-fine" role="status">Saved settings for {restored.join(', ')} were not valid and the defaults are in use.</p>}
    {error && <p className="tn-error" role="alert">{error}</p>}
  </section>;
}

/** v6.8.8.6 Gate R (Ty, 12-05): the selected model's own tools, the first part of the rail's one Tools section (they were a
 *  separate "Model tools" block in the parameters, beside a second "Tools" section). Same facts, same words. */
export function TaiModelTools({ mode }: { mode: TaiSessionMode }) {
  useSyncExternalStore(subscribeDeepBrain, deepBrainRevision);
  useSyncExternalStore(subscribeModelConfig, modelConfigVersion);   // v6.8.8.10 s3 (A3): Live 1's tools follow its model choice
  useSyncExternalStore(subscribeRealtimePrefs, realtimePrefsRevision, realtimePrefsRevision);   // and his Tools in cloud voice sessions switch (B)
  const cardId = cardForMode(mode), found = MODEL_CARDS.find(c => c.id === cardId), card = found ? liveCardFor(modelCardFor(found, loadDeepBrain()), modelConfigValues()) : undefined;
  if (!card) return null;
  return <div className="taui-model-tools" data-tai-model-tools={card.id}>
    {card.tools.length ? <dl className="taui-model-truth">{card.tools.map(f => <Fact key={f.label} f={f} />)}</dl> : <p className="tai-fine">{`Same as ${seatedName()} and Apple:`} LocAI actions are app-directed and need your approval.</p>}
  </div>;
}

function Fact({ f }: { f: TaiFact }) {
  return <div className="taui-model-fact"><dt>{f.label} <span className={`taui-state is-${f.state}`}>{STATE_LABEL[f.state]}</span></dt><dd data-tai-fact-state={f.state}>{f.value}<small className="tai-fine">{f.basis}</small></dd></div>;
}

function SectionControls({ section, values, live, startedWith, onSet, onRestore, multiple }: { section: TaiConfigSection; values: TaiConfigValues; live: boolean; startedWith: TaiConfigValues | null; onSet: (key: string, v: unknown) => void; onRestore: () => void; multiple: boolean }) {
  const current = values[section] as unknown as Record<string, unknown>, started = startedWith?.[section] as unknown as Record<string, unknown> | undefined;
  const receipt = configReceipt(section, values[section]);
  const guardrailModes = appleGuardrailSupport();
  const isDefault = JSON.stringify(values[section]) === JSON.stringify(DEFAULT_VALUES[section]);
  return <div className="taui-model-section" data-tai-config-section={section} data-tai-config-id={receipt.configId}>
    {multiple && <p className="field-label">{SECTION_LABEL[section]}</p>}
    {controlsFor(section).map(c => {
      const v = current[c.key], pending = live && c.binding === 'session' && started !== undefined && JSON.stringify(started[c.key]) !== JSON.stringify(v);
      const sdkBlocked = c.kind === 'choice' && c.sdk === 'apple-guardrails' && !guardrailModes?.includes('permissive-content-transformations');
      const offWhy = controlOffWhy(c, current);   // v6.8.8.10 s3 (A3): Live 1's thinking level while 3.8 Live is chosen
      return <div key={c.key} className="taui-control" data-tai-control={`${section}.${c.key}`} data-binding={c.binding}>
        <div className="taui-control-head"><span title={c.basis}>{c.label}</span><strong data-tai-control-value>{fmt(c, v)}</strong></div>
        {c.kind === 'choice'
          ? <div className="locai-pill-group" role="radiogroup" aria-label={c.label}>{c.options.map(o => {
              const off = (sdkBlocked && o.value !== 'default') || !!offWhy;
              return <button key={o.value} type="button" role="radio" aria-checked={v === o.value} disabled={off} className={`locai-pill${v === o.value ? ' on' : ''}`} title={offWhy ?? (off ? 'This LocAI Senses build has not reported this mode. Rebuild LocAI Senses on this Mac, then check readiness.' : undefined)} onClick={() => onSet(c.key, o.value)}>{o.label}</button>;
            })}</div>
          : <div className="taui-control-row">
              {/* v6.8.8 Gate C: the shared Toggle in place of a raw checkbox; the same stored value (null = the default). */}
              {/* v6.8.8.9 s7 (G5): a control whose first stop is Off is one slider reading "Off" or its number, never a switch
                  reading On beside a value reading Off. */}
              {(c.defaultValue === null || !!c.nullLabel) && !c.offAtStart && <Toggle className="taui-control-default" label={c.nullLabel ?? 'Use the default'} showLabel checked={v === null} onChange={on => onSet(c.key, on ? null : snap(c, (c.min + c.max) / 2))} />}
              {c.offAtStart
                ? <input type="range" aria-label={c.label} aria-valuetext={fmt(c, v)} data-tai-control-off-at-start min={c.min - c.step} max={c.max} step={c.step} value={typeof v === 'number' ? v : c.min - c.step} onChange={e => { const n = Number(e.target.value); onSet(c.key, n < c.min ? null : snap(c, n)); }} />
                : <input type="range" aria-label={c.label} min={c.min} max={c.max} step={c.step} disabled={v === null} value={typeof v === 'number' ? v : c.min} onChange={e => onSet(c.key, snap(c, Number(e.target.value)))} />}
            </div>}
        {c.kind === 'number' && c.hint && <p className="tai-fine taui-control-note" data-tai-control-hint>{c.hint}</p>}
        <p className="tai-fine taui-control-note">{c.binding === 'turn' ? (live ? 'Applies from your next turn.' : 'Applies to each turn.') : pending ? <strong data-tai-control-pending>Pending · this session started with {fmt(c, started![c.key])}; applies when you start a new session.</strong> : 'Chosen when a session starts.'}{sdkBlocked ? ' Permissive needs a LocAI Senses build that reports it (checked when you check readiness).' : ''}</p>
        {c.kind === 'choice' && c.sdk && <p className="tai-fine taui-control-note" data-tai-control-basis>{c.basis}</p>}
        {offWhy && <p className="tai-fine taui-control-note" data-tai-control-off>{offWhy}</p>}
      </div>;
    })}
    <div className="taui-control-foot"><Button variant="quiet" size="sm" data-tai-restore-defaults={section} disabled={isDefault} onClick={onRestore}>Restore defaults</Button>
      <small className="tai-fine">Settings <code>{receipt.configId}</code>{isDefault ? ' · defaults' : ''} · recorded with each {section.startsWith('gemini') ? 'session' : 'turn'}.</small></div>
  </div>;
}

/** v6.8.8.2 Gate B — who sits in the deep seat of Qwen + Apple. Read at each turn; no new session mode. */
/* v6.8.8.2 after Gate B (Ty, 11-25): B9 makes this the one control for Apple's private cloud (the three-way Apple Cloud
   switch is retired); B7 makes Apple on device its fallback and Qwen on demand; B6 sends pictures to it when it takes them. */
/** v6.8.8.9 s5 (0.3): the model on this Mac by the seat's name (a function: it follows his choice). */
export const deepBrainHelp = (n: string = seatedName()) => `Private cloud: questions that need thought, and pictures you show her, go to Apple's Private Cloud Compute (through fm serve on this Mac), which may read your Mail, Calendar, Contacts, Reminders, Notes and what TIA sees. When it is at its limit or down, Abilities › Brains & Hub says who answers instead: Cloud Pro, ${n}, or she asks you. ${n} loads when she holds the seat here, or when you ask for ${n}. ${n}: everything stays on this Mac. Zero egress keeps everything on this Mac either way.`;
/* RESUME_AFTER_G2 G2b item 4 [T]: a segmented control (Private cloud · Qwen), not a caret menu, with its explanation under it.
   v6.8.8.8 s9 (Track 2, P2): Private cloud · Cloud Pro · Qwen. Cloud Pro's line says what it is and is not. When the "TAI Cloud
   Pro" shortcut is not on this Mac (read afresh when he chooses it), choosing it says how to add it and changes nothing. */
function DeepBrainSetting() {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const [value, setValue] = useState<DeepBrainChoice>(() => loadDeepBrainChoice());
  const [recipe, setRecipe] = useState(false);
  /* v6.8.8.9 s4 (Gate S1, Ty 12-14: two rows). "On this Mac: Qwen 3.5 4B" was cut off at the side rail's width. Row one,
     "Apple's cloud": Private cloud, Cloud Pro. Row two, "On this Mac": one choice per local model whose folder is on this Mac
     (the launcher's status lists them; until it is read, the one chosen). Each label is the profile's own, whole. */
  const [installed, setInstalled] = useState<readonly string[] | null>(null);
  const [features, setFeatures] = useState<LocalFeatures | null>(null);
  /* v6.8.8.9 s5 (0.2, 0.1b): each local model's last failed start (the launcher's record, or this page's), under her choice
     until she next starts; a start that needed room says the numbers there too. */
  const [failed, setFailed] = useState<Record<string, string>>({});
  useSyncExternalStore(subscribeLocalStart, localStartRevision, localStartRevision);
  useEffect(() => { let live = true; void readLocalSeatStatus().then(st => { if (!live) return; const list = st?.configured?.profiles; setInstalled(list ? list.filter(p => p.pythonExists && p.modelExists).map(p => p.key) : null); setFeatures(localFeaturesOf(st));
    setFailed(Object.fromEntries(LOCAL_MODEL_PROFILES.map(p => [p.key, failedStartOf(st, p.key)]).filter(([, f]) => f).map(([k, f]) => [k as string, localFailureLine(f as LocalFailedStart)]))); }); return () => { live = false; }; }, [value]);
  const choose = async (v: DeepBrainChoice) => {
    // Cloud Pro: his shortcuts are read afresh when he chooses it; not on this Mac, it says how to add it and saves nothing.
    if (v === 'cloud-pro') { const r = await cloudProReadiness({ fresh: true }).catch(() => null); if (r && !r.ready && r.why === 'not-set-up') { setRecipe(true); return; } }
    setRecipe(false); saveDeepBrain(v); setValue(loadDeepBrainChoice());
  };
  const line = CLOUD_OPTIONS.find(o => o.value === 'cloud-pro')?.line;
  const cloud = value === 'pcc' || value === 'cloud-pro', locals = localOptions().filter(o => installed ? installed.includes(o.value) : o.value === value);
  const missing = !cloud ? missingFeaturesLine(features, value) : null;
  return <div className="taui-control" data-tai-deep-brain>
    <div className="taui-control-head"><span>Deep brain</span></div>
    <div className="taui-deep-row" data-tai-deep-row="cloud"><p className="field-label">Apple's cloud</p>
      <Segmented label="Deep brain: Apple's cloud" fill columns={CLOUD_OPTIONS.length} value={cloud ? value : ('' as DeepBrainChoice)} tabs={CLOUD_OPTIONS.map(o => ({ id: o.value, label: o.label }))} onChange={v => void choose(v)} /></div>
    {locals.length > 0 && <div className="taui-deep-row" data-tai-deep-row="local"><p className="field-label">On this Mac</p>
      <Segmented label="Deep brain: on this Mac" fill columns={locals.length} value={!cloud ? value : ('' as DeepBrainChoice)} tabs={locals.map(o => ({ id: o.value, label: o.label }))} onChange={v => void choose(v)} /></div>}
    {/* v6.8.8.9 s6 (0b.5): the chosen model's start line only (a failure, or the memory note); another model's last failure
        stays in the Diagnostics card. */}
    {locals.filter(o => !cloud && o.value === value).map(o => { const mine = localStartLineOf(o.value), line = mine?.line ?? failed[o.value]; return line ? <p key={o.value} className="tai-fine taui-control-note" role="status" data-tai-local-start={o.value} data-failed={mine ? mine.failed : true}>{line}</p> : null; })}
    {!cloud && <QwenToolsSwitch />}
    {!cloud && <LocalListensSwitch />}
    {missing && <p className="tai-fine taui-control-note" role="status" data-tai-local-missing>{missing}</p>}
    <p className="tai-fine taui-control-note">{deepBrainHelp()}</p>
    {(value === 'cloud-pro' || recipe) && line && <p className="tai-fine taui-control-note" data-tai-cloud-pro-line>{line}</p>}
    {recipe && <p className="tai-fine taui-control-note" role="status" data-tai-cloud-pro-recipe>{`Cloud Pro isn't set up on this Mac, so nothing changed. ${CLOUD_PRO_RECIPE}`}</p>}
    <DeepNowLine />
  </div>;
}
/* v6.8.8.9 s4 (G4): what the local model in the seat could not do when it loaded (the worker's probes: its tool parser, the
   prefix cache and its abort, pictures), said in one line where he chooses the model. Nothing is assumed: a feature the
   worker has not reported is not named. */
type LocalFeatures = { profile: string | null; tools: boolean | null; prefixCache: boolean | null; prefillAbort: boolean | null; pictures: boolean | null; /** v6.8.8.9 s10 (Z6): the worker's own reason the kept start is off */ keptWhy?: string | null };
const localFeaturesOf = (st: Awaited<ReturnType<typeof readLocalSeatStatus>>): LocalFeatures | null => {
  const x = st as { keptStart?: { why?: unknown } | null; health?: { identity?: { profile?: string }; features?: Record<string, { enabled?: boolean; reason?: unknown } | undefined>; visionCheck?: { ok?: boolean } | null } } | null, h = x?.health;
  if (!h?.features) return null;
  const f = h.features, on = (k: string) => (f[k] ? f[k]!.enabled === true : null);
  // Z6: the launcher's record of why (it loads her once more first), else the worker's own reason; one short line
  const why = [x?.keptStart?.why, f.prefixCache?.reason].find((w): w is string => typeof w === 'string' && !!w.trim());
  return { profile: h.identity?.profile ?? null, tools: on('tools'), prefixCache: on('prefixCache'), prefillAbort: on('prefillAbort'), pictures: h.visionCheck ? h.visionCheck.ok === true : null, keptWhy: why ? why.replace(/\s+/g, ' ').trim().slice(0, 100) : null };
};
export function missingFeaturesLine(f: LocalFeatures | null, key: string): string | null {
  if (!f || f.profile !== key) return null;
  const gone = [f.tools === false && 'her tools (no tool-call parser for this model)', f.prefixCache === false && `a kept start (${f.keptWhy || 'no prefix cache'})`, f.prefillAbort === false && 'stopping mid-read', f.pictures === false && 'pictures'].filter(Boolean);
  return gone.length ? `${localLabelOf(key) ?? 'This model'} loaded without ${gone.join(', ')}.` : null;
}
/* v6.8.8.9 s1 Gate C (C2): one switch under the Deep brain selector's local model, off by default, with one line saying what
   it does. v6.8.8.9 s4 (S2): it applies to the local model chosen, and names it. */
const subscribeQwenTools = (cb: () => void) => { const a = onQwenTools(() => cb()), b = subscribeDeepBrain(cb); return () => { a(); b(); }; };
function QwenToolsSwitch() {
  const on = useSyncExternalStore(subscribeQwenTools, () => qwenToolsOn(), () => qwenToolsOn());
  useSyncExternalStore(subscribeDeepBrain, deepBrainRevision, deepBrainRevision);
  return <div className="taui-control-sub" data-tai-qwen-tools={on ? 'on' : 'off'}>
    <Toggle label={localToolsLabel()} showLabel checked={on} onChange={v => setQwenTools(v)} />
    <p className="tai-fine taui-control-note">{localToolsLine()}</p>
  </div>;
}
/* v6.8.8.9 s8 (Gate A, A7): his second switch for a local model that hears (scripts/local-models.json `audio`), beside "uses her
   tools", off by default: the recording of a turn goes with it when the transcriber was unsure (heard.ts). Not shown for a
   model that takes no clip. */
const subscribeListens = (cb: () => void) => { const a = onLocalListens(() => cb()), b = subscribeDeepBrain(cb); return () => { a(); b(); }; };
function LocalListensSwitch() {
  const on = useSyncExternalStore(subscribeListens, () => localListensOn(), () => localListensOn());
  useSyncExternalStore(subscribeDeepBrain, deepBrainRevision, deepBrainRevision);
  if (!seatHears()) return null;
  return <div className="taui-control-sub" data-tai-local-listens={on ? 'on' : 'off'}>
    <Toggle label={listensLabel()} showLabel checked={on} onChange={v => setLocalListens(v)} />
    <p className="tai-fine taui-control-note">{listensLine}</p>
  </div>;
}
/* v6.8.8.6 session 3 (C6): who answers deep turns now, as the last check found it (deepSeat availability), not the setting. */
const DEEP_NOW_NAME = { pcc: "Apple's private cloud", 'cloud-pro': 'Cloud Pro', get qwen() { return seatedLocalModel().label; }, paid: 'The paid brain you chose' } as const;
function DeepNowLine() {
  const now = useSyncExternalStore(subscribeDeepNow, lastDeepNow, lastDeepNow);
  const text = !now ? 'Who answers deep turns is checked when TIA starts.'
    : now.brain ? `Deep turns now: ${DEEP_NOW_NAME[now.brain]}.${now.reason ? ` ${now.reason}` : ''}`
    : now.reason ?? 'No deep brain is ready.';
  return <p className="tai-fine taui-control-note" role="status" data-tai-deep-now={now?.brain ?? (now ? 'none' : 'unchecked')}>{text}</p>;
}

/** RESUME_AFTER_G2 G2b item 4 [T]: the rail's second section, after the selected brain's parameters: who answers ordinary
 *  turns (TIA's local brain setting) and who sits in the deep seat. Only TIA (Qwen + Apple Intelligence) has them, and
 *  neither has another home (Abilities › Brains & Hub holds abilities, not these), so the rail is their one home. */
export function TaiBrainSettings() {
  return <section className="taui-model-section taui-brain-settings" data-tai-brain-settings aria-label="TIA's brains">
    <h4 className="taui-open-head">Brains</h4>
    <LocalBrainSetting />
    <DeepBrainSetting />
  </section>;
}

/** v6.8.7 decision 4 — who answers ordinary turns in Qwen + Apple. Read at each turn; grants no authority. */
function LocalBrainSetting() {
  useSyncExternalStore(subscribeLocalBrain, localBrainRevision, localBrainRevision);
  const [error, setError] = useState('');
  const reported = appleContextBasis() === 'runtime-reported';
  // v6.8.8.3 Gate C: the deep seat by the brain that holds it (the Deep brain setting), not "Qwen" whoever answers.
  const deepName = DEEP_BRAIN_SENTENCE[loadDeepBrain()];
  const value = loadLocalBrainPreference();
  return <div className="taui-control" data-tai-local-brain>
    <div className="taui-control-head"><span>Local brain</span></div>
    <Segmented label="TIA's local brain" fill columns={3} value={value} tabs={LOCAL_BRAIN_OPTIONS.map(o => ({ id: o.value, label: o.label }))}
      onChange={v => { try { saveLocalBrainPreference(v); setError(''); } catch { setError("TIA's local brain could not be saved."); } }} />
    <p className="tai-fine taui-control-note">{`Automatic: Apple Intelligence answers quick things; ${deepName} answers anything that needs explaining, and music, technical, advice and planning questions${reported ? '' : " (this Mac doesn't report Apple's context window, so each turn is decided before anyone answers)"}. ${deepName[0]!.toUpperCase()}${deepName.slice(1)} also answers images, requests too long for Apple, and whenever Apple is unavailable or fails; the reply says who answered. Applies from the next turn.`}</p>
    {error && <p className="ui-alert" role="alert">{error}</p>}
  </div>;
}
