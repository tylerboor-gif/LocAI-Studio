// ── link/worldsDesk.ts (v6.8.8.14 session 2, Gate B1) — the desk that makes and asks for his iPhone, in LocAI's open page ──
//
// Home has checked who asks, that the composer he saw is the one here, and his daily limit. Checked again here, where the prices, the keys and the switches
// are: the model is still offered, what he sent holds for it, Zero-egress is off, a key is there, and the estimate is under his Hard Stop. Then it runs as
// LocAI's own pages run it, is booked as they book it, and is filed where they file it. His Stop ends the request; what is not known of its cost
// by then is said as not known (session 2 of v6.8.8.13).
import type { ChatMessage, HistoryEntry } from '../../../types';
import type { SpeakerRunArgs } from '../../../components/RoundtableWorkspace';
import type { Speaker } from '../../roundtable';
import type { UsageReceipt } from '../../requestTrace';
import { idbGet, makeThumbnail } from '../../idb';
import { captureVideoFrame } from '../../videoFrame';
import { takeInterruptedUsage } from '../../inferenceBroker';
import { usageSpendTruth } from '../../hubSpendTruth';
import { chatSystemFor } from '../../systemPrompts';
import { providerName, registryKeyFor } from '../../providerNames';
import { normalSurfacePriceGate } from '../../normalSurfacePricing';
import { activeConversationId, conversationById, createConversation, ensureConversationsLoaded, patchConversation, setActiveConversation } from '../../conversationStore';
import { zeroEgressBlocks } from '../cloudPrefs';
import { composerPayload, type ComposerMaker, type ComposerModel, type ComposerPayload } from './composerContract';
import { fitAsk, fitValues, quoteAsk, quoteMake, ratioOf, withinLimits, type Values } from './composerMath';
import { createWorldsGallery, shapeOfPicture } from './worldsGallery';
import { createWorldsTable } from './worldsTable';
import type { SeatCharge } from '../../roundtableRunner';
import { missingKey, runMake, type MakeCharge, type MakeJob, type MakeKeys } from './worldsMake';
import type { MindAnswer } from './protocol';
import type { TellWorld, WorldsDesk } from './worlds';

export interface DeskDeps {
  /** What the app has now: read each time, never kept. */
  keys: () => MakeKeys; openaiKey: () => string; hasKeyFor: (speaker: Speaker) => boolean;
  /** The one sender behind every provider (senders.ts makeRunRoundtableSpeaker). */ speak: (a: SpeakerRunArgs) => Promise<void>;
  file: (e: HistoryEntry) => void; booked: (provider: string, model: string, c: MakeCharge) => void; asked: (provider: string, model: string, usd: number, o: { taskId: string; receipt?: UsageReceipt; /** what the books call it; none: an Interact turn */ taskClass?: string }) => void;
  /** v6.9 S2 (B2): a Roundtable seat, as that page books it */ seated?: (c: SeatCharge) => string | undefined;
  contract?: () => ComposerPayload; /* tests */ make?: typeof runMake; filedWithinMs?: number;
}
type Fields = Record<string, unknown>;
const no = (code: MindAnswer['code'], reason: string): MindAnswer => ({ ok: false, code, reason });
const obj = (v: unknown): Fields => (v && typeof v === 'object' ? v as Fields : {});
/** Interact's own page for each provider: his chats from the phone stand among the others there. */
const SURFACE: Readonly<Record<string, string>> = { xai: 'chat', openai: 'gpt-chat', gemini: 'gemini-chat', kimi: 'kimi-chat', anthropic: 'claude-chat', deepseek: 'deepseek-chat', zai: 'zai-chat', alibaba: 'alibaba-chat' };
const HISTORY = 36, DELTA_MS = 70, PLAIN = /^data:image\/(?:jpeg|png|webp);base64,/;

export function createWorldsDesk(d: DeskDeps): WorldsDesk & { close(): void } {
  const contract = d.contract ?? (() => composerPayload()), running = new Map<string, AbortController>(), gallery = createWorldsGallery({ makers: () => contract().generate.models, openaiKey: d.openaiKey, file: e => d.file(e), filed });
  const limitsOf = (r: Fields) => ({ hardStopUsd: typeof r.hardStopUsd === 'number' && r.hardStopUsd > 0 ? r.hardStopUsd : null, unknownOk: r.unknownOk === true, day: null });
  const limited = (usd: number | null, r: Fields): MindAnswer | null => { const l = withinLimits(usd, limitsOf(r)); return l.ok ? null : no(l.by === 'no-price' ? 'no-price' : 'hard-stop', l.reason); };
  const shut = (): MindAnswer | null => { const why = zeroEgressBlocks(); return why ? no('zero-egress', 'Zero-egress is on at your Mac, so nothing leaves it.') : null; };

  /** What a phone sent, held to what this LocAI offers today. */
  function admitMake(b: Fields): { ok: true; job: MakeJob; maker: ComposerMaker; usd: number | null } | MindAnswer {
    const closed = shut(); if (closed) return closed;
    const r = obj(b.request), prompt = String(r.prompt ?? '').trim(), sources = Array.isArray(r.sources) ? r.sources.length : 0;
    const m = contract().generate.models.find(x => x.provider === r.provider && x.model === r.model);
    if (!m?.controls || !m.sources) return no('retired', `${m?.label ?? 'That model'} cannot be used from here any more. Pick another.`);
    if (!prompt) return no('invalid', 'Say what to make first.');
    if (m.promptMax && prompt.length > m.promptMax) return no('invalid', `${m.label} takes at most ${m.promptMax} characters.`);
    if (sources > m.sources.max) return no('invalid', m.sources.max ? `${m.label} takes at most ${m.sources.max} of your pictures.` : `${m.label} takes no picture.`);
    if (m.sources.needs && !sources) return no('invalid', `${m.label} starts from a picture. Add one.`);
    const key = missingKey(m.provider, d.keys()); if (key) return no('no-key', key);
    const video = m.kinds.includes('video'); if (m.provider === 'alibaba' || m.provider === 'zai') { const g = normalSurfacePriceGate(m.provider, m.model, video ? 'video' : 'image', d.keys().alibaba?.deployment.region); if (!g.ok) return no('no-price', g.detail); }
    const facts = { controls: m.controls, quote: m.quote ?? null }, values = fitValues(facts, r.values, sources), usd = quoteMake(facts, values, sources);
    return limited(usd, r) ?? { ok: true, job: { provider: m.provider, model: m.model, video, prompt, values, sources: [] }, maker: m, usd };
  }
  function admitAsk(b: Fields): { ok: true; model: ComposerModel; values: Values; text: string; speaker: Speaker; conversation: string | null; usd: number | null } | MindAnswer {
    const closed = shut(); if (closed) return closed;
    const r = obj(b.request), text = String(r.text ?? '').trim(), m = contract().interact.models.find(x => x.provider === r.provider && x.model === r.model);
    if (!m) return no('retired', 'That model is not in LocAI any more. Pick another.');
    if (!text) return no('invalid', 'Say something first.');
    const speaker = (m.provider === 'openai' ? 'gpt' : m.provider) as Speaker; if (!d.hasKeyFor(speaker)) return no('no-key', `Your Mac holds no ${m.providerName} key yet. Add it there, on its Account page.`);
    const c = typeof r.conversation === 'string' ? conversationById(r.conversation) : null, before = c ? c.messages.slice(-HISTORY).reduce((n, x) => n + x.content.length, 0) : 0, values = fitAsk(m as never, r.values), usd = quoteAsk(m, values, text.length + before);
    return limited(usd, r) ?? { ok: true, model: m, values, text, speaker, conversation: c && !c.archived ? c.id : null, usd };
  }

  const table = createWorldsTable({ contract, hasKeyFor: s => d.hasKeyFor(s), speak: a => d.speak(a), seated: c => d.seated?.(c), running, shut, limited });
  const total = (list: MakeCharge[]): number | null => (list.some(c => c.usd === null) ? null : list.reduce((n, c) => n + c.usd!, 0));
  /** Is it really in the Gallery? Said only then. */
  async function filed(ids: string[]): Promise<boolean> { const until = Date.now() + (d.filedWithinMs ?? 15_000); for (;;) { const here = await Promise.all(ids.map(id => idbGet(`meta:${id}`))); if (here.every(Boolean)) return true; if (Date.now() > until) return false; await new Promise(f => setTimeout(f, 150)); } }
  async function small(e: HistoryEntry, video: boolean) {
    const thumb = video ? await captureVideoFrame(e.outputUrl, 480, 0.75).catch(() => '') : await makeThumbnail(e.outputUrl, 480, 0.75).catch(() => '');
    const size = thumb ? await shapeOfPicture(thumb) : null;
    return { entry: { ...e, ...(thumb && !e.thumbnailUrl ? { thumbnailUrl: thumb } : {}) }, picture: { id: e.id, ...(thumb ? { thumb } : {}), ratio: size ?? ratioOf(e.aspectRatio) ?? ratioOf(e.resolution) ?? 1, ...(video ? { seconds: Number(e.duration) || 0 } : {}) } };
  }
  async function make(id: string, b: Fields, tell: TellWorld): Promise<MindAnswer> {
    const a = admitMake(b); if (!('job' in a)) return a;
    /* Stop counts from here: the pictures it is made from are read first, and that takes a moment too. */
    const uris: string[] = [], stop = new AbortController(); running.set(id, stop); let began = false;
    try {
    for (const s of (obj(b.request).sources as Array<{ dataUri?: string; gallery?: string; gallerySource?: unknown }> | undefined) ?? []) {
      let u = String(s.dataUri ?? '');
      if (s.gallery || s.gallerySource) { const got = s.gallery ? await gallery.gallery('open', { id: s.gallery, full: true, device: b.device }) : await gallery.source(s.gallerySource, b.device); if (!got.ok) return got; u = String(got.result?.dataUri ?? ''); }
      if (/^data:image\//.test(u) && !PLAIN.test(u)) u = await makeThumbnail(u, 3072, 0.92);   // a kind no maker takes, drawn again
      if (!PLAIN.test(u)) return no('invalid', 'One of your pictures could not be read.'); uris.push(u);
    }
    if (stop.signal.aborted) return no('refused', 'Stopped. Nothing was sent.');
    began = true;
    } finally { if (!began) running.delete(id); }
    const charges: MakeCharge[] = []; let last = 0, taken = false;
    const job = { ...a.job, sources: uris }, step = (line: string, percent?: number) => { if (percent === undefined && Date.now() - last < 400) return; last = Date.now(); tell('make.progress', { makeId: id, line: line.slice(0, 200), ...(percent !== undefined ? { percent: Math.min(100, Math.max(0, percent)) } : {}) }); };
    void (async () => {
      step(job.video ? 'Filming' : 'Making it');
      try {
        const entries = await (d.make ?? runMake)(job, d.keys(), { signal: stop.signal, step, charged: c => { charges.push(c); d.booked(job.provider, job.model, c); }, accepted: () => { taken = true; } }, a.usd);
        const kept = await Promise.all(entries.map(e => small(e, job.video))); for (const k of kept) d.file({ ...k.entry, originSurface: k.entry.originSurface ?? 'iphone' });
        const whole = await filed(entries.map(e => e.id));
        tell('make.done', { makeId: id, ok: true, spentUsd: charges.length ? total(charges) : null, pictures: kept.map(k => k.picture), line: whole ? 'In your Gallery on your Mac' : 'Made. Your Gallery on your Mac has not filed it yet' });
      } catch (e) {
        const stopped = stop.signal.aborted, lost = !charges.length && (taken || stopped || e instanceof TypeError);   // the maker had it, or it had left, and nobody said what it cost: never told as nothing
        if (lost) d.booked(job.provider, job.model, { usd: null });
        tell('make.done', { makeId: id, ok: false, ...(stopped ? { stopped: true } : {}), line: stopped ? 'Stopped. What the maker had begun may still be billed.' : `${String((e as Error)?.message ?? e).slice(0, 330)}${lost && taken ? ' The maker had begun, so it may still be billed.' : ''}`, ...(charges.length ? { spentUsd: total(charges) } : lost ? { spentUsd: null } : { spentUsd: 0 }) });
      } finally { running.delete(id); }
    })();
    return { ok: true, result: { makeId: id, ...(a.usd !== null ? { usd: a.usd } : {}) } };
  }
  async function ask(id: string, b: Fields, tell: TellWorld): Promise<MindAnswer> {
    if (b.surface === 'roundtable') return table.ask(id, b, tell);
    await ensureConversationsLoaded();
    const a = admitAsk(b); if (!('model' in a)) return a;
    const { model: m, values: v, speaker } = a, provider = registryKeyFor(speaker), surface = SURFACE[provider] ?? 'chat', at = Date.now(), mine: ChatMessage = { id: `u-${id}`, role: 'user', content: a.text, timestamp: at } as ChatMessage, stop = new AbortController();
    // A new chat of the phone's stands in the list; the one he has open at the Mac stays open.
    let conversation = a.conversation; if (!conversation) { const was = activeConversationId(surface); conversation = createConversation(surface, provider, { messages: [mine], config: { model: m.model } }).id; if (was) setActiveConversation(surface, was); } else patchConversation(conversation, c => ({ messages: [...c.messages, mine] }));
    const earlier = (conversationById(conversation)?.messages ?? [mine]).filter(x => (x.role === 'user' || x.role === 'assistant') && x.content.trim()).slice(-HISTORY - 1);
    running.set(id, stop); let text = '', sent = 0, timer: ReturnType<typeof setTimeout> | null = null, cost = 0, unknown = false, tokens = { inputTokens: 0, outputTokens: 0 }, receipt: UsageReceipt | undefined;
    const flush = () => { if (timer) clearTimeout(timer); timer = null; if (text.length > sent) { tell('ask.delta', { askId: id, text: text.slice(sent) }); sent = text.length; } };
    const spend = (usd: number, r?: UsageReceipt) => { cost += usd; unknown ||= r ? usageSpendTruth(r).unresolved : !(usd > 0); if (r) receipt = r; d.asked(provider, m.model, usd, { taskId: id, receipt: r }); };
    /** Null: part of it nobody could price, and what was held for it is the larger. */
    const known = () => (unknown && cost <= (a.usd ?? 0.25) ? null : cost);
    const settle = (more: Partial<ChatMessage>) => patchConversation(conversation!, c => ({ messages: [...c.messages, { id: `a-${id}`, role: 'assistant', content: text, timestamp: Date.now(), requestedModel: m.model, effectiveModel: m.model, responseProvider: provider, elapsedMs: Date.now() - at, cost, ...tokens, ...(receipt ? { receipt } : {}), ...more } as ChatMessage] }));
    const limits = limitsOf(obj(b.request)), label = [m.label, v.effort ? String(v.effort) : ''].filter(Boolean).join(' · ');
    void (async () => {
      try {
        await d.speak({ speaker, model: m.model, system: chatSystemFor(speaker, ''), messages: earlier.map(x => ({ role: x.role as 'user', content: x.content })), signal: stop.signal,
          onChunk: t => { text += t; timer ??= setTimeout(flush, DELTA_MS); }, onCost: spend, onUsage: u => { tokens = { inputTokens: tokens.inputTokens + u.inputTokens, outputTokens: tokens.outputTokens + u.outputTokens }; },
          ...(typeof v.temperature === 'number' ? { temperature: v.temperature } : {}), ...(v.effort ? { effort: v.effort as never } : {}), ...(v.thinking === false ? { thinkingMode: 'off' as const } : {}), ...(v.fast === true ? { speed: 'fast' as const } : {}), capIsDefault: true,
          tools: Object.fromEntries((v.tools as string[]).map(t => [t, true])) as never, identity: { conversationKey: conversation!, turnIds: earlier.map(x => x.id), newTurnId: `a-${id}`, newUserText: a.text } as never,
          trace: { actionId: id, surface: 'interact', kind: 'initial', ...(limits.hardStopUsd !== null ? { budget: { id, ceilingUsd: limits.hardStopUsd, allowUnknownPricing: limits.unknownOk } as never } : {}) } });
        flush(); settle({}); tell('ask.done', { askId: id, ok: true, text, label, spentUsd: known(), conversation: conversation! });
      } catch (e) {
        const left = takeInterruptedUsage(e), stopped = stop.signal.aborted || (e as Error)?.name === 'AbortError'; if (left) spend(usageSpendTruth(left).knownUsd, left);
        flush(); if (text.trim()) settle({ costEstimated: true } as Partial<ChatMessage>);
        tell('ask.done', { askId: id, ok: false, text, label, ...(stopped ? { stopped: true, line: 'Stopped' } : { line: String((e as Error)?.message ?? e).slice(0, 380) }), spentUsd: known(), conversation: conversation! });
      } finally { running.delete(id); }
    })();
    return { ok: true, result: { askId: id, conversation, ...(a.usd !== null ? { usd: a.usd } : {}) } };
  }
  return {
    async quote(b) { if (b.type === 'ask' && b.surface === 'roundtable') return table.quote(b); if (b.type === 'ask') await ensureConversationsLoaded(); const a = b.type === 'ask' ? admitAsk(b) : admitMake(b); return 'usd' in a ? { ok: true, result: { usd: a.usd } } : a as MindAnswer; },
    make, ask, gallery: gallery.gallery,
    stop(id) { const c = running.get(id); if (!c) return no('not-found', 'That is over already.'); c.abort(); return { ok: true, result: { stopped: id } }; },
    close() { for (const c of running.values()) c.abort(); gallery.stop(); },
  };
}
export { providerName };
