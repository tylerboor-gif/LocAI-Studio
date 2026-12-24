import { WidgetBoard } from '../components/WidgetBoard';
import { WorkLogCard } from '../components/WorkLogPanel';
import { SpendLedger } from '../components/SpendLedger';
import { PROVIDER_TINT } from '../providerTints';
import { SPEAKER_META } from '../utils/roundtable';
import { providerIdForSpeaker } from '../utils/providerNames';

/** The Roundtable's Account page. (The file keeps its name from when the retired Compare space shared it.) */

/** Every provider that can hold a Roundtable seat, as the work log names it: read from the seats, so a new one is never missing. */
export const SEAT_PROVIDERS: string[] = Object.keys(SPEAKER_META).map(providerIdForSpeaker);

interface Props {
  xai: number;
  gpt: number;
  gemini: number;
  kimi: number;
  claude: number;
  xaiLife: number;
  gptLife: number;
  geminiLife: number;
  kimiLife: number;
  claudeLife: number;
  apiKey?: string;
  openaiKey?: string;
  /** v5.5.1 — one setter, keyed by provider (App.tsx setLifetimeSpend). */
  onSetLife?: (provider: 'xai' | 'gpt' | 'gemini' | 'kimi' | 'claude', v: number) => void;
}

const TINT = {
  xai: '#5E6AD2',
  gpt: '#0e9384',
  gemini: '#3b82f6',
  kimi: PROVIDER_TINT.kimi,
  claude: '#d97757',
};

export function CompareAccountPage(props: Props) {
  const session = props.xai + props.gpt + props.gemini + props.kimi + props.claude;
  const life = props.xaiLife + props.gptLife + props.geminiLife + props.kimiLife + props.claudeLife;

  return (
    /* ── v5.2.7.2 · THE WHOLE TAB IS A BOARD ─────────────────────────────
       v5.2.7 gave this page the shared panels on a board and left its own
       provider cards inside `.acct-page`, a two-column grid — so the board was
       a CHILD of that grid and could never be wider than half the page. That is
       the right-justified column with dead space beside it. Every card is a
       widget now and the board IS the page. */
    <WidgetBoard
      storageKey="locai-acct-layout-compare-v2"
      widgets={[
        { id: 'panel-1', title: 'Panel 1', defaultSpan: 6, node: (<>
            <SpendLedger
              title="Account"
              subtitle="Every provider’s spend, side by side. Session resets on restart; all-time is this browser’s running tally."
              session={[
                { label: 'xAI', value: props.xai, tint: TINT.xai, hint: 'xAI → Account' },
                { label: 'GPT', value: props.gpt, tint: TINT.gpt, hint: 'GPT → Account' },
                { label: 'Gemini', value: props.gemini, tint: TINT.gemini, hint: 'Gemini → Account' },
                { label: 'Kimi', value: props.kimi, tint: TINT.kimi, hint: 'Kimi → Account' },
                { label: 'Claude', value: props.claude, tint: TINT.claude, hint: 'Claude → Account' },
              ]}
              allTime={[
                { label: 'xAI', value: props.xaiLife, tint: TINT.xai, onSet: props.onSetLife && (v => props.onSetLife!('xai', v)) },
                { label: 'GPT', value: props.gptLife, tint: TINT.gpt, onSet: props.onSetLife && (v => props.onSetLife!('gpt', v)) },
                { label: 'Gemini', value: props.geminiLife, tint: TINT.gemini, onSet: props.onSetLife && (v => props.onSetLife!('gemini', v)) },
                { label: 'Kimi', value: props.kimiLife, tint: TINT.kimi, onSet: props.onSetLife && (v => props.onSetLife!('kimi', v)) },
                { label: 'Claude', value: props.claudeLife, tint: TINT.claude, onSet: props.onSetLife && (v => props.onSetLife!('claude', v)) },
              ]}
              footnote={`Session total of the five: counted above as a sum of ${session.toFixed(4)} this session and ${life.toFixed(4)} all-time. Cloud figures only. Forge and unComfy renders cost GPU time and are not counted.`}
            />
        </>) },
          
          
        { id: 'work-log', title: 'Work log', defaultSpan: 6, node: (
          <WorkLogCard provider={SEAT_PROVIDERS} />
        ) },
        
          
          
          
      ]}
    />
  );
}
