import React, { useRef, useState } from 'react';

// ── The interactive "Bullshit Sandbox" tutorial (v3.3.3 → v3.3.4) ────────────
// TyBoor wanted training wheels for ComfyUI: an interactive tutorial where you
// build a workflow by hand and learn WHY each piece goes where. v3.3.4 grows it
// into two flows (Text→Image and Image→Image) and three difficulty levels:
//   L1  Order the nodes         — drag shuffled nodes into execution order.
//   L2  Order + configure       — same, plus set each node's key parameter
//                                 (from tooltip'd dropdowns) before it locks;
//                                 the app wires the connections for you.
//   L3  Order + configure + wire — same as L2, but you draw the connections too.
// Every node and every choice carries flavor-text so a first-timer picks it up.

interface Param {
  key: string;
  label: string;
  options: string[];
  correct: string;
  why: string;
}
interface Slot {
  id: string;
  title: string;
  cls: string;
  role: string;
  why: string;
  emoji: string;
  gives: string;
  needs: string;
  /** L2/L3: the one parameter the learner configures on this node. */
  param?: Param;
  /** ids of earlier nodes this node draws an input from (for L3 wiring). */
  wiresFrom?: string[];
}

// ── Text → Image chain (mirrors buildT2I) ────────────────────────────────────
const T2I: Slot[] = [
  { id: 'model', title: 'Load Model', cls: 'UnetLoaderGGUF', emoji: '🧠',
    role: 'Loads the model file — the thing that actually paints.',
    why: 'Nothing can happen until the model is in memory. It is the painter; the rest of the graph just tells it what to paint.',
    gives: 'MODEL', needs: 'nothing — a starting point, it just loads a file',
    param: { key: 'unet', label: 'Which model file', options: ['flux2-klein-4b-Q6.gguf', 'sd15.ckpt', 'nonsense.txt'], correct: 'flux2-klein-4b-Q6.gguf',
      why: 'A GGUF Flux model is the one that runs on Apple Silicon. The .ckpt is the wrong architecture here, and a .txt is not a model at all.' } },
  { id: 'clip', title: 'Load Text Encoder', cls: 'CLIPLoader', emoji: '🔤',
    role: 'Loads the text encoder that turns your words into numbers.',
    why: 'The model does not read English. The encoder translates your prompt into a shape the model understands. FLUX.2 uses a Qwen3 encoder.',
    gives: 'CLIP', needs: 'nothing — another loader, it reads the encoder file',
    param: { key: 'clip', label: 'Encoder file', options: ['qwen3-4b.safetensors', 'clip_l.safetensors', 'vae.safetensors'], correct: 'qwen3-4b.safetensors',
      why: 'FLUX.2 pairs with a Qwen3 encoder. clip_l is for FLUX.1, and a VAE is not a text encoder at all — picking the wrong one gives the classic shape-mismatch error.' } },
  { id: 'vae', title: 'Load VAE', cls: 'VAELoader', emoji: '🎨',
    role: 'Loads the VAE — the translator between latent space and pixels.',
    why: 'The model works in a compressed "latent" space, not real pixels. The VAE converts between the two.',
    gives: 'VAE', needs: 'nothing — the last of the three loaders',
    param: { key: 'vae', label: 'VAE file', options: ['flux2-vae.safetensors', 'qwen3-4b.safetensors'], correct: 'flux2-vae.safetensors',
      why: 'FLUX.2 uses its own flux2-vae. The encoder file is not a VAE — they are different tools for different jobs.' } },
  { id: 'prompt', title: 'Encode Prompt', cls: 'CLIPTextEncode', emoji: '✍️',
    role: 'Runs your prompt through the encoder you just loaded.',
    why: 'This is where your words become "conditioning" — the steering signal. It needs the CLIP from the encoder loader.',
    gives: 'CONDITIONING', needs: 'the CLIP from the Text Encoder loader', wiresFrom: ['clip'] },
  { id: 'latent', title: 'Empty Canvas', cls: 'EmptyFlux2Latent', emoji: '🖼️',
    role: 'Makes a blank latent image of your chosen size to paint onto.',
    why: 'Text-to-image starts from noise on a blank canvas. This sets the dimensions.',
    gives: 'LATENT', needs: 'nothing — it makes an empty canvas at your chosen size',
    param: { key: 'size', label: 'Canvas size', options: ['1024×1024', '512×512', '4096×4096'], correct: '1024×1024',
      why: 'Flux is trained around one megapixel. 512 is too small and looks degraded; 4096 duplicates subjects and may run out of memory. 1024 is the sweet spot.' } },
  { id: 'sampler', title: 'Sample', cls: 'SamplerCustomAdvanced', emoji: '⚙️',
    role: 'The actual work: denoises the canvas toward your prompt, step by step.',
    why: 'The engine room. It takes the model, your conditioning, the blank canvas and a schedule, and turns noise into an image — still in latent space.',
    gives: 'LATENT', needs: 'the MODEL, your CONDITIONING, and the empty LATENT canvas', wiresFrom: ['model', 'prompt', 'latent'],
    param: { key: 'steps', label: 'Steps', options: ['4', '20', '150'], correct: '4',
      why: 'Klein is distilled to 4 steps — more just wastes time for no gain. A non-distilled model would want ~20. 150 is always overkill.' } },
  { id: 'decode', title: 'Decode', cls: 'VAEDecode', emoji: '🌈',
    role: 'Converts the finished latent into real pixels using the VAE.',
    why: 'The sampler output is still compressed. The VAE turns it into an image you can see.',
    gives: 'IMAGE', needs: 'the sampled LATENT and the VAE', wiresFrom: ['sampler', 'vae'] },
  { id: 'save', title: 'Save Image', cls: 'SaveImage', emoji: '💾',
    role: 'Writes the finished picture to disk.',
    why: 'The end of every workflow. The app reads this file back and drops it in your Gallery.',
    gives: 'FILE', needs: 'the finished IMAGE from Decode', wiresFrom: ['decode'] },
];

// ── Image → Image chain (mirrors buildI2I) ───────────────────────────────────
// Same spine, but the blank canvas is replaced by loading a source image and
// encoding IT into the latent the sampler starts from.
const I2I: Slot[] = [
  T2I[0], T2I[1], T2I[2],
  { id: 'load', title: 'Load Source Image', cls: 'LoadImage', emoji: '📷',
    role: 'Loads the photo you want to transform.',
    why: 'Image-to-image starts from YOUR picture instead of a blank canvas. This is the only structural difference from text-to-image.',
    gives: 'IMAGE', needs: 'nothing — it loads your uploaded photo' },
  { id: 'prompt', title: 'Encode Prompt', cls: 'CLIPTextEncode', emoji: '✍️',
    role: 'Runs your prompt through the encoder — describes the change you want.',
    why: 'In image-to-image your prompt says what to CHANGE about the source. It still becomes conditioning via the CLIP encoder.',
    gives: 'CONDITIONING', needs: 'the CLIP from the Text Encoder loader', wiresFrom: ['clip'] },
  { id: 'encode', title: 'Encode Source', cls: 'VAEEncode', emoji: '🔻',
    role: 'Compresses your source photo into the latent space the model works in.',
    why: 'The sampler works on latents, not pixels. Your photo has to be pushed through the VAE into a latent before it can be sampled. This replaces the empty canvas.',
    gives: 'LATENT', needs: 'your loaded IMAGE and the VAE', wiresFrom: ['load', 'vae'] },
  { id: 'sampler', title: 'Sample', cls: 'SamplerCustomAdvanced', emoji: '⚙️',
    role: 'Denoises from your source latent toward the prompt.',
    why: 'Same engine as text-to-image, but it starts from your encoded photo instead of noise, so the result keeps your composition.',
    gives: 'LATENT', needs: 'the MODEL, CONDITIONING, and your encoded source LATENT', wiresFrom: ['model', 'prompt', 'encode'],
    param: { key: 'denoise', label: 'Denoise strength', options: ['0.5', '0.9', '1.0'], correct: '0.5',
      why: 'Denoise controls how much of the source survives. ~0.5 keeps your composition and restyles it; 1.0 ignores the source entirely (that is just text-to-image).' } },
  { id: 'decode', title: 'Decode', cls: 'VAEDecode', emoji: '🌈',
    role: 'Converts the finished latent back into pixels.',
    why: 'The VAE turns the sampled latent into a visible image.',
    gives: 'IMAGE', needs: 'the sampled LATENT and the VAE', wiresFrom: ['sampler', 'vae'] },
  { id: 'save', title: 'Save Image', cls: 'SaveImage', emoji: '💾',
    role: 'Writes the finished picture to disk.',
    why: 'The end of every workflow. The app reads it back into your Gallery.',
    gives: 'FILE', needs: 'the finished IMAGE from Decode', wiresFrom: ['decode'] },
];

const CONFETTI = ['✨', '🎉', '⭐', '💫', '🌟'];
type Flow = 't2i' | 'i2i';
type Level = 1 | 2 | 3;

function shuffle<T>(arr: T[]): T[] {
  const s = [...arr];
  for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
  return s;
}

export function SandboxTutorial() {
  const [flow, setFlow] = useState<Flow>('t2i');
  const [level, setLevel] = useState<Level>(1);
  const solution = flow === 't2i' ? T2I : I2I;

  const [tray, setTray] = useState<Slot[]>(() => shuffle(T2I));
  const [placed, setPlaced] = useState<(Slot | null)[]>(() => T2I.map(() => null));
  const [params, setParams] = useState<Record<string, string>>({});     // node id → chosen option
  const [wired, setWired] = useState<Record<string, boolean>>({});      // node id → wiring confirmed
  const [dragId, setDragId] = useState<string | null>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const [wrong, setWrong] = useState<{ slot: number; msg: string } | null>(null);
  const [justPlaced, setJustPlaced] = useState<number | null>(null);
  // v3.4 B4: live wire drag — source node id + cursor position relative to the track.
  const [wireDrag, setWireDrag] = useState<{ fromId: string; x: number; y: number } | null>(null);
  const [dropHover, setDropHover] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const nodeEls = useRef<Record<string, HTMLDivElement | null>>({});

  function restart(nextFlow: Flow, _nextLevel: Level) {
    const sol = nextFlow === 't2i' ? T2I : I2I;
    setTray(shuffle(sol));
    setPlaced(sol.map(() => null));
    setParams({}); setWired({}); setWrong(null);
  }
  function pickFlow(f: Flow) { setFlow(f); restart(f, level); }
  function pickLevel(l: Level) { setLevel(l); restart(flow, l); }

  const nextOpen = placed.findIndex(p => !p);

  // A node is fully "done" in its slot when: placed, and (L1) that's it, or
  // (L2/L3) its parameter is correctly set, and (L3) its wiring is confirmed.
  function nodeComplete(node: Slot): boolean {
    if (level >= 2 && node.param && params[node.id] !== node.param.correct) return false;
    if (level >= 3 && node.wiresFrom && node.wiresFrom.length > 0 && !wired[node.id]) return false;
    return true;
  }
  const allDone = placed.every(p => p && nodeComplete(p));

  function tryPlace(slotIndex: number, node: Slot) {
    const correct = solution[slotIndex];
    if (slotIndex !== nextOpen) {
      setWrong({ slot: slotIndex, msg: `Build in order — slot ${nextOpen + 1} is next. A workflow is a chain; you cannot place a later step before the things that feed it exist.` });
      setTimeout(() => setWrong(null), 3500);
      return;
    }
    if (node.id !== correct.id) {
      setWrong({ slot: slotIndex, msg: `Not quite. Slot ${slotIndex + 1} needs "${correct.title}" — it ${correct.needs}.` });
      setTimeout(() => setWrong(null), 4200);
      return;
    }
    setPlaced(prev => { const n = [...prev]; n[slotIndex] = node; return n; });
    setTray(prev => prev.filter(t => t.id !== node.id));
    setJustPlaced(slotIndex);
    setTimeout(() => setJustPlaced(null), 700);
  }

  const progress = placed.filter((p, i) => p && nodeComplete(solution[i])).length;

  return (
    <div className="card">
      {/* Flow + level selectors. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>🧩 Build a workflow — training wheels on</span>
        <span style={{ flex: 1 }} />
        <div style={{ display: 'inline-flex', background: 'var(--bg3)', borderRadius: 9, padding: 2 }}>
          {(['t2i', 'i2i'] as Flow[]).map(f => (
            <button key={f} onClick={() => pickFlow(f)}
              style={{ fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 7, border: 'none', cursor: 'pointer',
                background: flow === f ? 'var(--accent)' : 'transparent', color: flow === f ? 'var(--accent-contrast, #fff)' : 'var(--text-dim)' }}>
              {f === 't2i' ? 'Text→Image' : 'Image→Image'}
            </button>
          ))}
        </div>
        <div style={{ display: 'inline-flex', background: 'var(--bg3)', borderRadius: 9, padding: 2 }}>
          {([1, 2, 3] as Level[]).map(l => (
            <button key={l} onClick={() => pickLevel(l)} title={l === 1 ? 'Order the nodes' : l === 2 ? 'Order + configure parameters' : 'Order + configure + wire it yourself'}
              style={{ fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 7, border: 'none', cursor: 'pointer',
                background: level === l ? 'var(--accent)' : 'transparent', color: level === l ? 'var(--accent-contrast, #fff)' : 'var(--text-dim)' }}>
              L{l}
            </button>
          ))}
        </div>
      </div>

      <div style={{ height: 4, borderRadius: 2, background: 'var(--bg3)', marginBottom: 14, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${(progress / solution.length) * 100}%`, background: 'var(--accent)', transition: 'width 0.4s cubic-bezier(0.34,1.4,0.64,1)' }} />
      </div>

      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: 4 }}>
        {level === 1 && <>Drag each node onto the next glowing slot, <strong>in the order the work actually happens</strong>. Right snaps in; wrong tells you why.</>}
        {level === 2 && <>Same as before, plus <strong>configure each node</strong>: after you place it, pick its setting from the dropdown (hover for why). The app wires the connections for you once it is set right.</>}
        {level === 3 && <>The full deal: place each node, configure it, <strong>and confirm its wiring yourself</strong> — connect it to the earlier nodes that feed it. This is ComfyUI with a coach looking over your shoulder.</>}
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.55, marginBottom: 16 }}>
        This is the real {flow === 't2i' ? 'Text→Image' : 'Image→Image'} pipeline — finish it and you know exactly what that tab builds for you.
      </div>

      {/* The linear build track. */}
      <div
        ref={trackRef}
        style={{ position: 'relative', display: 'flex', gap: 0, overflowX: 'auto', overflowY: 'visible', paddingTop: 20, paddingBottom: 48, alignItems: 'stretch' }}
        onDragOver={level >= 3 && wireDrag ? (e) => {
          e.preventDefault();
          const track = trackRef.current;
          if (!track) return;
          const r = track.getBoundingClientRect();
          setWireDrag(prev => prev ? { ...prev, x: e.clientX - r.left + track.scrollLeft, y: e.clientY - r.top } : null);
        } : undefined}
        onDrop={level >= 3 ? () => { setWireDrag(null); setDropHover(null); } : undefined}
      >
        {/* v3.4 B4: SVG wire layer — permanent completed wires + live drag preview. */}
        {level >= 3 && (
          <svg
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 4, overflow: 'visible' }}
          >
            <defs>
              <linearGradient id="wire-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="1" />
              </linearGradient>
            </defs>
            {/* Permanent wires for completed connections */}
            {placed.map((node) => {
              if (!node?.wiresFrom) return null;
              return node.wiresFrom.map(srcId => {
                if (!wired[node.id + ':' + srcId] && !wired[node.id]) return null;
                const fromEl = nodeEls.current[srcId];
                const toEl = nodeEls.current[node.id];
                const track = trackRef.current;
                if (!fromEl || !toEl || !track) return null;
                const tr = track.getBoundingClientRect();
                const fr = fromEl.getBoundingClientRect();
                const tor = toEl.getBoundingClientRect();
                const x1 = fr.right - tr.left + track.scrollLeft - 8;
                const y1 = fr.top + fr.height / 2 - tr.top;
                const x2 = tor.left - tr.left + track.scrollLeft + 8;
                const y2 = tor.top + tor.height / 2 - tr.top;
                const mx = (x1 + x2) / 2;
                const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
                return (
                  <path key={`${srcId}->${node.id}`} d={d}
                    fill="none" stroke="url(#wire-grad)" strokeWidth="2.5"
                    strokeLinecap="round"
                    className="sandbox-wire-done"
                  />
                );
              });
            })}
            {/* Live drag wire */}
            {wireDrag && (() => {
              const fromEl = nodeEls.current[wireDrag.fromId];
              const track = trackRef.current;
              if (!fromEl || !track) return null;
              const tr = track.getBoundingClientRect();
              const fr = fromEl.getBoundingClientRect();
              const x1 = fr.right - tr.left + track.scrollLeft - 8;
              const y1 = fr.top + fr.height / 2 - tr.top;
              const x2 = wireDrag.x;
              const y2 = wireDrag.y;
              const mx = (x1 + x2) / 2;
              const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
              return (
                <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2.5"
                  strokeLinecap="round" strokeDasharray="6 4"
                  className="sandbox-wire-live"
                />
              );
            })()}
          </svg>
        )}
        {solution.map((sol, i) => {
          const node = placed[i];
          const isNext = i === nextOpen;
          const isWrong = wrong?.slot === i;
          const celebrate = justPlaced === i;
          const paramSet = !node?.param || params[node.id] === node.param.correct;
          const needsWire = level >= 3 && node?.wiresFrom && node.wiresFrom.length > 0;
          const complete = node ? nodeComplete(node) : false;
          return (
            <React.Fragment key={sol.id}>
              <div
                ref={el => { if (node) nodeEls.current[node.id] = el; }}
                onDragOver={e => { if (!node) { e.preventDefault(); setHoverSlot(i); } }}
                onDragLeave={() => setHoverSlot(null)}
                onDrop={e => {
                  e.preventDefault(); setHoverSlot(null);
                  const dropped = tray.find(t => t.id === dragId);
                  if (dropped) tryPlace(i, dropped);
                  setDragId(null);
                }}
                style={{
                  minWidth: 176, maxWidth: 176, borderRadius: 12, padding: 12,
                  border: complete ? '1.5px solid var(--accent)'
                    : node ? '1.5px solid #d97706'
                    : isWrong ? '2px solid #ef4444'
                    : isNext ? '2px dashed var(--accent)'
                    : '1.5px dashed var(--border)',
                  background: complete ? 'var(--accent-bg)'
                    : node ? 'rgba(217,119,6,0.06)'
                    : hoverSlot === i ? 'var(--accent-bg)'
                    : isNext ? 'var(--bg2)' : 'var(--bg)',
                  opacity: node || isNext ? 1 : 0.5,
                  transform: celebrate ? 'scale(1.05)' : 'scale(1)',
                  transition: 'transform 0.35s cubic-bezier(0.34,1.6,0.64,1), background 0.2s, border-color 0.2s',
                  position: 'relative',
                  zIndex: 5,
                }}>
                {i === 0 && !node && (
                  <div style={{ position: 'absolute', top: -13, left: '50%', transform: 'translateX(-50%)',
                    background: 'var(--accent)', color: 'var(--accent-contrast, #fff)', fontSize: 9.5, fontWeight: 800,
                    letterSpacing: '0.05em', padding: '3px 10px', borderRadius: 999, whiteSpace: 'nowrap', boxShadow: '0 3px 10px rgba(0,0,0,0.2)' }}>★ START HERE</div>
                )}
                <div style={{ fontSize: 9, color: 'var(--text-dimmer)', fontWeight: 700, marginBottom: 6 }}>STEP {i + 1}</div>
                {node ? (
                  <>
                    <div style={{ fontSize: 20, marginBottom: 4 }}>{node.emoji}</div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 2 }}>{node.title}</div>
                    <div style={{ fontSize: 8.5, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)', marginBottom: 6 }}>{node.cls}</div>
                    <div style={{ fontSize: 9.5, color: 'var(--text-dim)', lineHeight: 1.5, marginBottom: node.param && level >= 2 ? 8 : 0 }}>{node.role}</div>

                    {/* L3: a draggable output handle. Live SVG wire follows the
                        cursor while dragging (v3.4 B4). */}
                    {level >= 3 && complete && (
                      <div draggable
                        onDragStart={e => {
                          e.dataTransfer.setData('wire-source', node.id);
                          e.dataTransfer.effectAllowed = 'link';
                          e.stopPropagation();
                          const track = trackRef.current;
                          if (track) {
                            const r = track.getBoundingClientRect();
                            setWireDrag({ fromId: node.id, x: e.clientX - r.left + track.scrollLeft, y: e.clientY - r.top });
                          }
                        }}
                        onDragEnd={() => { setWireDrag(null); setDropHover(null); }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'grab', marginBottom: 4,
                          padding: '3px 8px', borderRadius: 6, background: 'var(--accent)', color: 'var(--accent-contrast, #fff)',
                          fontSize: 8.5, fontWeight: 700, userSelect: 'none',
                          boxShadow: wireDrag?.fromId === node.id ? '0 0 0 3px var(--accent-bg)' : undefined }}>
                        ● {node.gives} — drag to wire
                      </div>
                    )}

                    {/* L2/L3: parameter dropdown. */}
                    {level >= 2 && node.param && (
                      <div style={{ marginBottom: 6 }}>
                        <div style={{ fontSize: 8.5, color: 'var(--text-dimmer)', marginBottom: 3 }} title={node.param.why}>
                          {node.param.label} <span style={{ opacity: 0.6 }}>ⓘ</span>
                        </div>
                        <select
                          value={params[node.id] ?? ''}
                          title={node.param.why}
                          onChange={e => {
                            const v = e.target.value;
                            setParams(prev => ({ ...prev, [node.id]: v }));
                          }}
                          style={{ width: '100%', fontSize: 10, padding: '4px 5px', borderRadius: 6,
                            border: `1px solid ${paramSet ? 'var(--accent)' : 'var(--border)'}`, background: 'var(--bg2)', color: 'var(--text)' }}>
                          <option value="">— choose —</option>
                          {node.param.options.map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                        {params[node.id] && !paramSet && (
                          <div style={{ fontSize: 8.5, color: '#ef4444', marginTop: 3, lineHeight: 1.4 }}>{node.param.why}</div>
                        )}
                        {paramSet && (
                          <div style={{ fontSize: 8.5, color: 'var(--accent-text)', marginTop: 3 }}>✓ good choice</div>
                        )}
                      </div>
                    )}

                    {/* L3: wiring. Each required source must be dragged onto this
                        node's input port. The SVG layer draws the live wire. */}
                    {needsWire && paramSet && (() => {
                      const remaining = (node.wiresFrom || []).filter(w => !(wired[node.id + ':' + w]));
                      const allWired = remaining.length === 0;
                      if (allWired && !wired[node.id]) setWired(prev => ({ ...prev, [node.id]: true }));
                      const isHot = dropHover === node.id;
                      return remaining.length > 0 ? (
                        <div
                          onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'link'; setDropHover(node.id); }}
                          onDragLeave={() => setDropHover(null)}
                          onDrop={e => {
                            e.preventDefault();
                            e.stopPropagation();
                            const src = e.dataTransfer.getData('wire-source');
                            if (remaining.includes(src)) {
                              setWired(prev => ({ ...prev, [node.id + ':' + src]: true }));
                            }
                            setWireDrag(null);
                            setDropHover(null);
                          }}
                          style={{
                            border: isHot ? '2px solid var(--accent)' : '1.5px dashed var(--accent)',
                            borderRadius: 8, padding: '6px 8px', fontSize: 9,
                            color: 'var(--accent-text)', textAlign: 'center', lineHeight: 1.4,
                            cursor: 'default',
                            background: isHot ? 'var(--accent-bg)' : 'transparent',
                            boxShadow: isHot ? '0 0 0 4px var(--accent-bg), 0 0 20px color-mix(in srgb, var(--accent) 35%, transparent)' : undefined,
                            transition: 'background 0.15s, box-shadow 0.15s, border-color 0.15s',
                          }}>
                          🔌 Drop a source here — needs: {remaining.map(w => solution.find(s => s.id === w)?.title ?? w).join(', ')}
                        </div>
                      ) : null;
                    })()}
                    {needsWire && wired[node.id] && (
                      <div style={{ fontSize: 8.5, color: 'var(--accent-text)' }}>✓ wired</div>
                    )}

                    {celebrate && (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, pointerEvents: 'none' }}>
                        {CONFETTI[i % CONFETTI.length]}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ minHeight: 92, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 6 }}>
                    <div style={{ fontSize: 20, opacity: 0.5 }}>{isNext ? '⬇' : '◌'}</div>
                    <div style={{ fontSize: 10, color: isNext ? 'var(--accent-text)' : 'var(--text-dimmer)', fontWeight: isNext ? 700 : 400, lineHeight: 1.4 }}>
                      {isNext ? 'Drop the next node here' : 'locked'}
                    </div>
                    {isNext && (
                      <div style={{ fontSize: 8.5, color: 'var(--text-dimmer)', lineHeight: 1.4, padding: '0 4px' }}>
                        {level === 1 && <>this step needs: <strong>{solution[i].needs}</strong></>}
                        {level === 2 && <>needs: <strong>{solution[i].needs}</strong> — gives <strong>{solution[i].gives}</strong></>}
                        {level === 3 && <><code>{solution[i].cls}</code> — wires from: <strong>{solution[i].wiresFrom?.join(', ') || 'none (loader)'}</strong></>}
                      </div>
                    )}
                  </div>
                )}
                {isWrong && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 6, zIndex: 5, background: '#7f1d1d', color: '#fff', fontSize: 9.5, lineHeight: 1.5, padding: '6px 8px', borderRadius: 8, boxShadow: '0 4px 14px rgba(0,0,0,0.3)' }}>
                    {wrong.msg}
                  </div>
                )}
              </div>
              {i < solution.length - 1 && (
                <div style={{ display: 'flex', alignItems: 'center', padding: '0 4px', color: complete ? 'var(--accent)' : 'var(--border)', fontSize: 16, transition: 'color 0.3s' }}>→</div>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Tray. */}
      {!allDone && tray.length > 0 && (
        <>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '6px 0 8px' }}>
            Node tray — drag these onto the track
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {tray.map(t => (
              <div key={t.id} draggable
                onDragStart={() => setDragId(t.id)} onDragEnd={() => setDragId(null)}
                title={t.why}
                style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'grab', padding: '8px 12px', borderRadius: 10,
                  background: 'var(--bg2)', border: '1.5px solid var(--border)', userSelect: 'none',
                  opacity: dragId === t.id ? 0.4 : 1, transition: 'opacity 0.15s' }}>
                <span style={{ fontSize: 18 }}>{t.emoji}</span>
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 700 }}>{t.title}</div>
                  <div style={{ fontSize: 8.5, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)' }}>{t.cls}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* When all placed but not all configured/wired, nudge. */}
      {!allDone && tray.length === 0 && (
        <div style={{ fontSize: 11, color: 'var(--text-dim)', padding: '10px 12px', background: 'var(--bg3)', borderRadius: 8, lineHeight: 1.5 }}>
          All nodes placed. {level >= 2 && 'Now set each node\'s parameter correctly (hover the ⓘ for hints). '}{level >= 3 && 'Then confirm each node\'s wiring. '}Finish them all to light up the workflow.
        </div>
      )}

      {/* Payoff. */}
      {allDone && (
        <div style={{ marginTop: 8, padding: 16, borderRadius: 12, background: 'var(--accent-bg)', border: '1.5px solid var(--accent)', textAlign: 'center' }}>
          <div style={{ fontSize: 26, marginBottom: 6 }}>🎉🧠🎨</div>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4, color: 'var(--accent-text)' }}>
            That is a complete {flow === 't2i' ? 'Text→Image' : 'Image→Image'} workflow{level >= 2 ? ', configured' : ''}{level >= 3 ? ' and wired' : ''} correctly.
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.65, maxWidth: 540, margin: '0 auto' }}>
            You just built exactly what the {flow === 't2i' ? 'Text→Image' : 'Image→Image'} tab assembles every time you hit Generate.
            {level < 3 && ' Ready for more? Bump the level up — configure the parameters yourself, then wire the whole thing by hand.'}
            {level === 3 && ' That is the full ComfyUI mental model. You could rebuild this from a blank grid now — but the good news is you never have to, because the app does it for you.'}
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" style={{ fontSize: 12 }} onClick={() => restart(flow, level)}>Build it again ↺</button>
            {level < 3 && <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => pickLevel((level + 1) as Level)}>Try level {level + 1} →</button>}
            {flow === 't2i' && <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => pickFlow('i2i')}>Now try Image→Image →</button>}
          </div>
        </div>
      )}
    </div>
  );
}
