
/** The executor's shape, shared with senders that hold a ref to it. */
export type RunAppToolFn = (
  n: string,
  a: Record<string, unknown>,
  onImage?: (uri: string) => void,
  by?: string,
) => Promise<string>;
import type { HistoryEntry } from '../types';
import { useSavedPrompts  } from '../hooks/useStorage';
import { estimateCost } from '../utils/costs';
import { logWork } from '../utils/workLog';
import { runMemoryCommand } from '../utils/memoryTool';
import { providerName } from '../utils/providerNames';
import { isHitlComputer } from '../utils/appTools';
import { geminiImage } from '../utils/gemini';
import { openaiGenerateImage } from '../utils/api';
import { generateTextToImage } from '../utils/api';
import { type SpaceId } from '../spaces';
import { type NoteMap, type Note } from '../utils/notes';

// ── runAppTool.ts (v5.5.1 — THE SEAM) ────────────────────────────────────────
// The app-tool executor: the one function every client tool call reaches after
// the approval card. Moved verbatim out of App.tsx as a factory with typed deps
// (see senders.ts for why). App.tsx builds it with React.useMemo on the same
// dependency array the original useCallback had.

export interface RunAppToolDeps {
  activeSpace: SpaceId | 'kimi';
  addEntryFiled: (e: HistoryEntry) => void;
  apiKey: string;
  geminiKey: string;
  noteScopeKey: string;
  notes: NoteMap;
  openaiKey: string;
  patchNote: (scope: string, patch: Partial<Note>) => void;
  savePrompt: ReturnType<typeof useSavedPrompts>['savePrompt'];
  scopeKey: string;
  /** v6.2 — app-tool generations must hit the same provider lifetime/session ledger as native pages. */
  onSpend?: (provider: string, usd: number) => void;
}

export function makeRunAppTool(deps: RunAppToolDeps) {
  const { activeSpace, addEntryFiled, apiKey, geminiKey, noteScopeKey, notes, openaiKey, patchNote, savePrompt, scopeKey, onSpend } = deps;
  return (
async (
  name: string,
  args: Record<string, unknown>,
  onImage?: (uri: string) => void,
  by?: string,
  askedBy?: string,
): Promise<string> => {
  const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
  /* v5.2.8.1 — writer comes from the CALLING MOUNT, never from the topbar.
     ChatPage keep-alives stay mounted; a GPT memory write while the topbar
     is on xAI used to stamp Grok onto Core_Memories_GPT.md. */
  const writer = by || providerName(activeSpace);
  switch (name) {
    case 'generate_image': {
      // v4.3.2.1: this used to navigate away to the generate tab. Being thrown
      // out of the conversation you were having is the wrong outcome — the
      // request was made in chat, so the picture belongs in chat. It renders
      // in the transcript and is filed to the archive like any other
      // generation, so nothing is lost by keeping it here.
      const prompt = str(args.prompt).trim();
      if (!prompt) throw new Error('No prompt was supplied.');
      const n = Math.min(4, Math.max(1, Number(args.count ?? 1) || 1));
      const aspect = str(args.aspect, 'square');
      // v4.3.3: this passed `size`, which the images endpoint does not accept —
      // hidden by an `as never` cast that skipped the type check. The documented
      // field is aspect_ratio, surfaced here as aspectRatio.
      const aspectRatio = aspect === 'portrait' ? '9:16'
        : aspect === 'landscape' ? '16:9'
        : '1:1';
      /* ── ⚠️ v5.2.7 · THE PICTURE COMES FROM THE SPACE YOU ARE IN ─────────
         This called xAI unconditionally, so Gemini asked for an image and got
         one from Grok's Imagine — Ty caught it as an "odd quirk" and it was a
         real misattribution: the Gallery recorded provider 'xai' for a
         request Gemini made.
         Routing is per SPACE, with an explicit fallback rather than an
         implicit one: Anthropic and Moonshot HAVE NO IMAGE ENDPOINT AT ALL,
         so a picture asked for in those spaces must come from somewhere or
         not exist. Ty's call — Claude has always been able to reach for
         Grok's, and Kimi should be able to do the same. The fallback is
         STATED IN THE RETURNED STRING so the model knows which engine ran and
         does not claim otherwise, and the Gallery entry records the engine
         that actually made the picture rather than the space that asked. */
      /* v5.2.7.3 — GPT joins Gemini in using its own engine. Anthropic and
         Moonshot still borrow xAI's, because they have no image endpoint at
         all — that is a fact about those APIs, not a gap here. */
      /* ⚠️ v5.3.2.1 — THE ENGINE FOLLOWS THE MODEL THAT ASKED, NOT THE TAB.
         This keyed on `activeSpace`, which is the same thing as the asker in a
         single-provider space and is why it looked right from v5.2.7.3. In
         Compare and the Roundtable `activeSpace` is 'compare' for every pane
         and every seat, so all five fell through to xAI: Grok borrowed from
         itself, GPT borrowed from a competitor, and the Gallery recorded xAI
         for requests four other models made.
         `borrowed` was wrong in the other direction for the same reason — it
         compared against the tab, so xAI's own pane inside Compare reported
         itself as borrowing. Borrowed means the ASKER has no engine. */
      const asker = askedBy === 'openai' ? 'gpt' : (askedBy || activeSpace);
      const imageSpace: 'gemini' | 'gpt' | 'xai' =
        asker === 'gemini' ? 'gemini'
          : asker === 'gpt' ? 'gpt'
            : 'xai';
      const borrowed = imageSpace !== asker;
      /* v5.2.7.1 — record the ROUTING DECISION, not just the result. Ty
         reported a Gemini request still filed under xAI and I could not tell
         from the code whether the branch was skipped or the test predated the
         fix. A row naming the space, the engine and whether it was borrowed
         settles that in one turn instead of one build. */
      logWork({
        kind: 'run', provider: activeSpace, tool: 'generate_image',
        title: `Image engine: ${imageSpace}${borrowed ? ' (borrowed — this space has none)' : ''}`,
        detail: `asked by ${asker} in ${activeSpace} · routed to ${imageSpace}`,
        ok: true,
      });
      if (imageSpace === 'gemini') {
        if (!geminiKey) throw new Error('No Gemini key is stored, so nothing was generated.');
        const model = 'gemini-3.1-flash-image';
        let billed = 0;
        const out = await geminiImage({ key: geminiKey, model, prompt, aspectRatio, onReceipt: r => { if (r.usd != null) billed += r.usd; } });
        if (billed > 0) onSpend?.('gemini', billed);
        if (!out.length) throw new Error('The provider returned no image.');
        const uris = await Promise.all(out.map(o => new Promise<string>((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(String(fr.result));
          fr.onerror = () => rej(new Error('Could not read the generated image.'));
          fr.readAsDataURL(o.blob);
        })));
        for (const uri of uris) {
          addEntryFiled({
            id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            mode: 'text-to-image', prompt, outputUrl: uri,
            provider: 'gemini', model,
            // Gemini prices images per output token and this app has no
            // per-image figure for it, so the cost is omitted rather than
            // invented (C7.3) — the Gallery renders no line instead of a zero.
            timestamp: Date.now(),
          } as never);
          onImage?.(uri);
        }
        return `Generated ${uris.length} image${uris.length === 1 ? '' : 's'} with ${model}`
          + ` and filed ${uris.length === 1 ? 'it' : 'them'} to the gallery.`;
      }
      if (imageSpace === 'gpt') {
        if (!openaiKey) throw new Error('No OpenAI key is stored, so nothing was generated.');
        const model = 'gpt-image-2';
        let billed = 0;
        const uris = await openaiGenerateImage(openaiKey, prompt, {
          n, model,
          onReceipt: r => { if (r.usd != null) billed += r.usd; },
          size: aspect === 'portrait' ? '1024x1536'
            : aspect === 'landscape' ? '1536x1024'
              : '1024x1024',
        });
        if (!uris.length) throw new Error('The provider returned no image.');
        if (billed > 0) onSpend?.('openai', billed);
        for (const uri of uris) {
          addEntryFiled({
            id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            mode: 'text-to-image', prompt, outputUrl: uri,
            provider: 'openai', model,
            // Priced per image by size and quality, which this app does not
            // track for the tool path — omitted rather than invented (C7.3).
            timestamp: Date.now(),
          } as never);
          onImage?.(uri);
        }
        return `Generated ${uris.length} image${uris.length === 1 ? '' : 's'} with ${model}`
          + ` and filed ${uris.length === 1 ? 'it' : 'them'} to the gallery.`;
      }
      if (!apiKey) {
        throw new Error(borrowed
          ? 'This space has no image model of its own, and no xAI key is stored to borrow, '
            + 'so nothing was generated.'
          : 'No xAI key is stored, so nothing was generated.');
      }
      /* v5.1.8 (E1) — the model is named explicitly rather than left to the
         client's default, because the Gallery entry has to record WHICH model
         made the picture. An entry that cannot say where it came from is the
         same problem as an unpriced one: the archive is the permanent record,
         and a record missing its provenance cannot be judged later. */
      const imageModel = 'grok-imagine-image-quality';
      let billed = 0;
      const uris = await generateTextToImage(apiKey, prompt, { n, aspectRatio, model: imageModel, onReceipt: r => { if (r.usd != null) billed += r.usd; } });
      if (billed > 0) onSpend?.('xai', billed);
      if (!uris.length) throw new Error('The provider returned no image.');
      for (const uri of uris) {
        addEntryFiled({
          id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          mode: 'text-to-image',
          prompt,
          outputUrl: uri,
          provider: 'xai',
          // E1 — attribution. `model` is what the Gallery card reads; the cost
          // is recorded so this entry is not the '—' case the v5.1.7.3 fix
          // exists to handle. Priced per image at the tier actually used.
          model: imageModel,
          /* ⚠️ v5.2.2.1 — `estimateCost` returns a CostEstimate OBJECT
             ({low, high, label}), not a number. v5.1.8 stored the object
             straight into a numeric field, so every image Claude generated
             through the app tool carried `estimatedCost = {…}` — and the
             Gallery's detail overlay, which is the one surface that calls
             `.toFixed` on it, threw the moment you opened one. The entry
             itself was fine; opening it was not.
             Midpoint, matching what TextToVideo already does with the same
             helper. */
          estimatedCost: (() => {
            const c = estimateCost('text-to-image', undefined, undefined, 1, imageModel);
            return (c.low + c.high) / 2;
          })(),
          timestamp: Date.now(),
        } as never);
        // E2 — hand it to whoever asked, so it appears in that conversation.
        onImage?.(uri);
      }
      return `Generated ${uris.length} image${uris.length === 1 ? '' : 's'} with ${imageModel}`
        + (borrowed
          ? ' (this space has no image model of its own, so xAI generated it — say so'
            + ' if you mention where the picture came from)'
          : '')
        + ` and filed ${uris.length === 1 ? 'it' : 'them'} to the gallery.`;
    }
    case 'save_prompt': {
      const text = str(args.text).trim();
      if (!text) throw new Error('No prompt text was supplied.');
      savePrompt(text, scopeKey as never);
      return `Saved to the prompt library on this tab as "${str(args.title, 'Untitled')}".`;
    }
    /* ⚠️ v5.2.5 — MEMORY, ON THE OTHER ROUTE.
       There are two paths from "the model asked" to "the app did it". The
       AWAITING route (Claude, Kimi, Gemini) goes through `toolBridge`, which
       intercepts `memory` before it ever reaches this switch. The REPORTING
       route (xAI, GPT) raises a proposal card and lands HERE — where there
       was no `memory` case, so it fell through to "Unknown action: memory.
       Nothing has run."
       That is why Ty's Claude → GPT → xAI test produced a file whose
       provenance read "last by Claude": Claude was the only one who had ever
       successfully written. The other two were erroring, visibly, and the
       error looked like a UI quirk rather than a missing handler.
       Same dispatch, same store, same provenance — the two routes must agree
       about what tools exist, and now they do by calling the same function. */
    case 'memory': {
      /* v5.2.8.1 — `by` is the mount's writer. The previous comment claiming
         this route is only reached from a card in the visible space was
         false: memory auto-runs from onToolCall with no card, and ChatPages
         are keep-alive. */
      const outcome = await runMemoryCommand(args as never, {
        by: writer,
      });
      if (outcome.isError) throw new Error(outcome.text);
      return outcome.text;
    }
    case 'add_note': {
      const text = str(args.text).trim();
      if (!text) throw new Error('No note text was supplied.');
      /* ⚠️ v5.4.1 — THE STICKY NOTE IS PER SESSION AT THE ROUNDTABLE.
         `scopeKey` is per PAGE, which was right when a note was a scratchpad
         for a tab. Sessions became a real object since, so every roundtable
         shared one note and a finding written at one table turned up at the
         next with nothing to say it came from elsewhere.
         Scoped the way memory is, from the surface the caller passed. Chat,
         Code and the generative pages keep the page-level note, which is
         still what they want. */
      const existing = notes[noteScopeKey]?.text ?? '';
      patchNote(noteScopeKey, {
        open: true,
        text: existing ? `${existing}\n${text}` : text,
        provenance: notes[noteScopeKey]?.provenance ?? { createdBy: by || 'Model', provider: askedBy, session: noteScopeKey, createdAt: Date.now(), turnId: str(args.__locaiTurnId) || undefined },
      });
      return 'Added to this tab\'s note.';
    }
    default: {
      if (isHitlComputer(name)) {
        const shot = str(args.screenshot);
        if (shot.startsWith('data:image')) return shot;
        return 'The user skipped this computer/browser action. Continue without a screenshot.';
      }
      throw new Error(`This version of Studio has no action called "${name}".`);
    }
  }
}
  );
}
