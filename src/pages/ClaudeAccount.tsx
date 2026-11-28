import {accountSpine,accountBoardKey} from '../components/accountSpine';
import {AccountSection} from '../components/AccountSection';
import {providerOperatorWidgets} from '../components/ProviderOperatorWidgets';
import {BalancePresentation} from '../components/ProviderBalance';
import type { ClaudeModel } from '../utils/anthropic';
import { WidgetBoard } from '../components/WidgetBoard';
import { WorkLogCard } from '../components/WorkLogPanel';
import { SpendLedger } from '../components/SpendLedger';
import { ApiConsole } from '../components/ApiConsole';

interface Props {
  onOpenConnections?:()=>void;
  apiKey: string;
  onKeyChange: (k: string) => void;
  spend: number;
  sessionSpend: number;
  models: ClaudeModel[];
  catalogProblem: string | null;
  onResetSpend: () => void;
  onSetSpend?: (v: number) => void;
  openaiKey?: string;
}


export function ClaudeAccountPage({ apiKey, spend, sessionSpend, models, catalogProblem, onResetSpend, onSetSpend, onOpenConnections }: Props) {
  return (
    /* ── v5.2.7.2 · THE WHOLE TAB IS A BOARD ─────────────────────────────
       v5.2.7 gave this page the shared panels on a board and left its own
       provider cards inside `.acct-page`, a two-column grid — so the board was
       a CHILD of that grid and could never be wider than half the page. That is
       the right-justified column with dead space beside it. Every card is a
       widget now and the board IS the page. */
    <WidgetBoard
      storageKey={accountBoardKey('claude')}
      widgets={accountSpine([
        ...providerOperatorWidgets('anthropic', apiKey, onOpenConnections),
        {id:'provider-balance',title:'Available balance',defaultSpan:6,node:<BalancePresentation source="Anthropic" unsupported="Balance is not exposed by the supported API"/>},
        
        {id:'spend-ledger',title:'Provider spend',defaultSpan:6,node:<SpendLedger session={[{label:'Claude',value:sessionSpend,tint:'#d97757'}]} allTime={[{label:'Claude',value:spend,tint:'#d97757',onSet:onSetSpend}]} onReset={onResetSpend} subtitle="LocAI recorded usage; separate from provider balance."/>},
        {id:'provider-diagnostics',title:'Catalog diagnostics',defaultSpan:6,node:<AccountSection title="Catalog diagnostics" summary={catalogProblem ?? `${models.length} provider models listed. Availability is separate from curated LocAI support; account execution entitlement is unverified.`}/>},
        { id: 'api-console', title: 'API Console', defaultSpan: 12,
          node: <ApiConsole provider="anthropic" apiKey={apiKey} proxyPrefix="/anthropic" hostLabel="api.anthropic.com" /> },
{ id: 'work-log', title: 'Work log', defaultSpan: 6, node: (
          <WorkLogCard provider="anthropic" />
        ) },
        
          
          
          
      ])}
    />
  );
}
