// v6.8.7.2 D11 — the one-time Gemini 4 Hydrogen tier notice (utils/geminiTierNotice.ts asks; this shows it).
import { useEffect, useState } from 'react';
import { Surface, SurfaceHead, Button, ButtonRow } from './ui';
import { registerTierConfirmer } from '../utils/geminiTierNotice';

export function GeminiTierNotice() {
  const [ask, setAsk] = useState<{ text: string; done: (ok: boolean) => void } | null>(null);
  useEffect(() => registerTierConfirmer((text) => new Promise<boolean>((resolve) => setAsk({ text, done: (ok) => { setAsk(null); resolve(ok); } }))), []);
  if (!ask) return null;
  return (
    <div className="ui-modal-backdrop" data-gemini-tier-notice onKeyDown={(e) => { if (e.key === 'Escape') ask.done(false); }}>
      <Surface level={2} role="dialog" aria-modal="true" aria-labelledby="gemini-tier-notice-title" className="ui-modal">
        <SurfaceHead id="gemini-tier-notice-title" title="Before your first Gemini 4 Hydrogen message" />
        <p>{ask.text}</p>
        <p>LocAI will remember your answer for this key.</p>
        <ButtonRow>
          <Button variant="primary" autoFocus onClick={() => ask.done(true)} data-tier-send>Send with this key</Button>
          <Button variant="secondary" onClick={() => ask.done(false)} data-tier-cancel>Don't send</Button>
        </ButtonRow>
      </Surface>
    </div>
  );
}
