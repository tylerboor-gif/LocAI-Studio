import {accountSpine,accountBoardKey} from '../components/accountSpine';
import {AccountSection} from '../components/AccountSection';
import {providerOperatorWidgets} from '../components/ProviderOperatorWidgets';
import {BalancePresentation} from '../components/ProviderBalance';
import { useState, useMemo } from 'react';
import { encode } from 'gpt-tokenizer';
import { ApiConsole } from '../components/ApiConsole';
import { OPENAI_CHAT_PRICING } from '../utils/openai';
import { WidgetBoard } from '../components/WidgetBoard';
import { WorkLogCard } from '../components/WorkLogPanel';
import { SpendLedger, AcctStat } from '../components/SpendLedger';


interface Props {
  onOpenConnections?:()=>void;
  apiKey: string;
  onChangeKey: (key: string) => void;
  onClearKey: () => void;
  totalSpend: number;
  lifetimeSpend: number;
  onResetLifetime: () => void;
  /** v5.5.1 — hand-set the all-time total (see App.tsx setLifetimeSpend). */
  onSetLifetime?: (v: number) => void;
}

function TokenizerCard() {
  const [text, setText] = useState('');
  const [model, setModel] = useState('gpt-5.6-terra');
  const [expectedOut, setExpectedOut] = useState(400);

  const tokens = useMemo(() => {
    try { return text ? encode(text).length : 0; }
    catch { return Math.ceil(text.length / 4); }
  }, [text]);

  const price = OPENAI_CHAT_PRICING[model];
  const inCost = price ? (tokens / 1e6) * price[0] : null;
  const outCost = price ? (expectedOut / 1e6) * price[1] : null;

  return (
    <AccountSection title="Tokenizer" summary="Exact token counts (OpenAI's o200k encoding), computed locally and offline. Input cost uses the selected rate; output is an estimate you control.">
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        rows={5}
        placeholder="Paste a prompt to count its tokens…"
        className="account-token-input"
      />
      <div className="account-actions">
        <select value={model} onChange={e => setModel(e.target.value)}
          className="account-select">
          {Object.keys(OPENAI_CHAT_PRICING).map(id => <option key={id} value={id}>{id}</option>)}
        </select>
        <label className="account-check">
          Expected reply length
          <input type="range" min={50} max={4000} step={50} value={expectedOut}
            onChange={e => setExpectedOut(Number(e.target.value))} className="account-range" />
          <span className="account-mono">{expectedOut} tok</span>
        </label>
      </div>
      <div className="acct-stat-grid">
        <AcctStat label="Input tokens" value={tokens.toLocaleString()} />
        <AcctStat label="≈ words" value={Math.round(tokens * 0.75).toLocaleString()} />
        <AcctStat label="Input cost (exact)" value={inCost === null ? 'n/a' : `$${inCost.toFixed(6)}`} />
        <AcctStat label={`Est. total @ ${expectedOut} out`} value={inCost === null || outCost === null ? 'n/a' : `$${(inCost + outCost).toFixed(5)}`} />
      </div>
      <div className="account-note">
        Honest caveats: prices are estimates per 1M tokens from public trackers —
        verify with the console below. Reasoning models also bill hidden thinking
        tokens at output rates. And every chat turn re-sends the whole
        conversation as input, so long threads cost more than their last message
        suggests. Actual usage appears under each reply in Chat.
      </div>
    </AccountSection>
  );
}

export function GptAccountPage({ apiKey, totalSpend, lifetimeSpend, onResetLifetime, onSetLifetime , onOpenConnections }: Props) {

  return (
    /* ── v5.2.7.2 · THE WHOLE TAB IS A BOARD ─────────────────────────────
       v5.2.7 gave this page the shared panels on a board and left its own
       provider cards inside `.acct-page`, a two-column grid — so the board was
       a CHILD of that grid and could never be wider than half the page. That is
       the right-justified column with dead space beside it. Every card is a
       widget now and the board IS the page. */
    <WidgetBoard
      storageKey={accountBoardKey('gpt')}
      widgets={accountSpine([
        ...providerOperatorWidgets('openai', apiKey, onOpenConnections),
        {id:'provider-balance',title:'Available balance',defaultSpan:6,node:<BalancePresentation source="OpenAI" unsupported="Balance is not exposed by the supported API"/>},   // v6.1 — the repository, on every account tab
        
        /* ⚠️ v5.4.1 — FOUR WIDGETS, NOT ONE. The key, the ledger, the tokenizer
           and the console were bundled under a single widget id, so the board
           could not move or resize them separately — the whole point of a widget
           board. And v5.4.0 added a SECOND console to a page that already had
           one, which is what Ty saw twice. Split, deduplicated, and each given
           a span so the board can lay them out. */
        { id: 'spend-ledger', title: 'Spend', defaultSpan: 6, node: (
          <SpendLedger
            subtitle="Totalled locally from each reply's usage object — OpenAI gives a normal project key no balance or spend endpoint, so this is our own honest tally, not an account balance."
            session={[
              { label: 'GPT', value: totalSpend, tint: '#0e9384' },
            ]}
            allTime={[
              { label: 'GPT', value: lifetimeSpend, tint: '#0e9384', onSet: onSetLifetime },
            ]}
            onReset={onResetLifetime}
            footnote="Usage and execution receipts retain known cost dimensions separately. An unresolved charge remains Unknown; inspect platform.openai.com for provider billing authority."
          />
        ) },
        { id: 'tokenizer', title: 'Tokenizer', defaultSpan: 6, node: <TokenizerCard /> },
          
          
        { id: 'api-console', title: 'API Console', defaultSpan: 12,
          node: <ApiConsole provider="openai" apiKey={apiKey} proxyPrefix="/openai" hostLabel="api.openai.com" /> },
        { id: 'work-log', title: 'Work log', defaultSpan: 6, node: (
          <WorkLogCard provider="openai" />
        ) },
        
          
          
          
      ])}
    />
  );
}
