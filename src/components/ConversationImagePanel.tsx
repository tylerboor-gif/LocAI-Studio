/**
 * ConversationImagePanel (v6.6.5.2 §10 / §13) — compact composer subtext.
 */
import { useEffect, useState } from 'react';
import { MaskCanvas } from './MaskCanvas';
import { toAlphaMask } from '../utils/imageMask';
import {
  buildImageTool, conversationImages, latestImage, lineageSummary,
  clampPartialImages, type ImageAction, type ImageGenerationToolConfig,
} from '../utils/interactImaging';

export const MAX_IMAGE_REFERENCES = 4;

/** v6.8.8.13 s2 (Gate B, gap 8): Off is a choice, and the first one. Cause: the panel had none, so every OpenAI chat turn carried
 *  the image tool as "Auto", with its instructions billed, whether a picture was wanted or not. */
type ImageChoice = 'off' | ImageAction;
const CHOICES: ReadonlyArray<{ value: ImageChoice; label: string }> = [{ value: 'off', label: 'Off' }, { value: 'auto', label: 'Auto' }, { value: 'generate', label: 'New' }, { value: 'edit', label: 'Edit' }];

export function ConversationImagePanel({ conversationId, onConfigure, exposed, railOn = false }: {
  conversationId: string;
  /** "Image generation" in the settings: on there means Auto here until he picks something else. */
  railOn?: boolean;
  /** null: no image tool goes with the next message. */
  onConfigure: (tool: ImageGenerationToolConfig | null, referenceUrls: string[]) => void;
  exposed: { generation: boolean; editing: boolean; partials: boolean };
}) {
  const [chosen, setChoice] = useState<ImageChoice | null>(null);
  const choice: ImageChoice = chosen ?? (railOn ? 'auto' : 'off');
  const [partials, setPartials] = useState(0);
  const [open, setOpen] = useState(false);
  const [masking, setMasking] = useState(false);
  const [maskUrl, setMaskUrl] = useState('');
  const [alphaMask, setAlphaMask] = useState('');
  const brush = 36;
  const [erasing, setErasing] = useState(false);
  const [clearSignal, setClearSignal] = useState(0);
  const [notice, setNotice] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  const images = conversationImages(conversationId);
  const latest = latestImage(conversationId);
  const canEdit = exposed.editing && !!latest;
  const refs = choice === 'off' ? [] : picked.length ? picked : (latest && (choice === 'edit' || !!alphaMask) ? [latest.url] : []);

  useEffect(() => {
    if (!exposed.generation) return;
    onConfigure(choice === 'off' ? null : buildImageTool({
      action: alphaMask ? 'edit' : choice,
      partialImages: partials,
      maskUrl: alphaMask || undefined,
    }), refs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exposed.generation, choice, partials, alphaMask, picked.join('|'), latest?.url, conversationId]);

  if (!exposed.generation) return null;

  /** Picking a picture or painting a mask asks for an edit, so it switches Off to Edit. */
  const editing = () => { if (choice === 'off') setChoice('edit'); };
  const toggleRef = (url: string) => {
    editing();
    setPicked(prev => {
      if (prev.includes(url)) return prev.filter(u => u !== url);
      if (prev.length >= MAX_IMAGE_REFERENCES) {
        setNotice(`At most ${MAX_IMAGE_REFERENCES} reference images. Nothing was added.`);
        return prev;
      }
      setNotice('');
      return [...prev, url];
    });
  };

  const attachMask = async () => {
    if (!maskUrl || !latest) { setNotice('Paint the area you want changed — the mask is empty.'); return; }
    const converted = await toAlphaMask(maskUrl, latest.url);
    if (!converted) { setNotice('Paint the area you want changed — the mask is empty.'); return; }
    setAlphaMask(converted.dataUri);
    editing();
    setNotice('Masked region attached to the next message.');
  };

  const extras = choice === 'off' ? [] : [
    choice === 'auto' ? null : (choice === 'generate' ? 'New' : 'Edit'),
    refs.length ? `${refs.length} refs` : null,
    partials ? `Partials ${partials}` : null,
    alphaMask ? 'Mask' : null,
  ].filter(Boolean);
  const summary = extras.length ? `Image: ${extras.join(' · ')} ▾` : `Image: ${choice === 'off' ? 'Off' : 'Auto'} ▾`;

  return (
    <div className="conv-image-wrap" data-panel="conversation-imaging">
      <button type="button" className="conv-image-summary" data-image-summary
        title="Image settings for the next message. Nothing is sent until you send."
        onClick={() => setOpen(v => !v)}>
        <span>{summary}</span>
      </button>
      {open && (
        <div className="conv-image-drawer conv-image" data-image-drawer>
          <div className="conv-image-row">
            <span className="conv-mode-row" role="radiogroup" aria-label="Image action">
              {CHOICES.map(({ value, label }) => (
                <button key={value} type="button" role="radio" aria-checked={choice === value}
                  className={`conv-mode-btn ${choice === value ? 'on' : ''}`}
                  disabled={value === 'edit' && !canEdit}
                  onClick={() => setChoice(value)}>
                  {label}
                </button>
              ))}
            </span>
            {exposed.partials && (
              <label className="hub-fine">Previews
                <select value={partials} onChange={e => setPartials(clampPartialImages(Number(e.target.value)))}>
                  {[0, 1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            )}
            {canEdit && <button type="button" className="hub-linkbtn" onClick={() => setMasking(v => !v)}>{masking ? 'Close mask' : 'Mask'}</button>}
            {(picked.length > 0 || alphaMask) && (
              <button type="button" className="hub-linkbtn" onClick={() => { setPicked([]); setAlphaMask(''); setMaskUrl(''); }}>Clear</button>
            )}
          </div>
          {masking && latest && (
            <div className="conv-mask">
              <MaskCanvas src={latest.url} brush={brush} erasing={erasing} clearSignal={clearSignal} onMaskChange={setMaskUrl} />
              <div className="conv-image-row">
                <button type="button" className={`hub-linkbtn ${erasing ? 'on' : ''}`} onClick={() => setErasing(v => !v)}>{erasing ? 'Erasing' : 'Painting'}</button>
                <button type="button" className="hub-linkbtn" onClick={() => { setClearSignal(n => n + 1); setMaskUrl(''); setAlphaMask(''); }}>Clear</button>
                <button type="button" className="btn btn-sm" onClick={() => void attachMask()}>Attach mask</button>
              </div>
            </div>
          )}
          {images.length > 0 && (
            <div className="conv-image-strip" data-image-refs>
              {images.map(img => {
                const on = refs.includes(img.url);
                return (
                  <button key={img.id} type="button" className={`conv-image-thumb ${on ? 'on' : ''}`} aria-pressed={on}
                    onClick={() => toggleRef(img.url)}>
                    <img src={img.url} alt="" />
                    {on && <span className="conv-image-badge">ref</span>}
                  </button>
                );
              })}
            </div>
          )}
          {notice && <span className="hub-fine" role="status">{notice}</span>}
          {latest && <span className="hub-fine">{lineageSummary(conversationId, latest.id)}</span>}
        </div>
      )}
    </div>
  );
}
