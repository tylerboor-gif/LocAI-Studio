import {accountSpine,accountBoardKey} from '../components/accountSpine';
import {providerOperatorWidgets} from '../components/ProviderOperatorWidgets';
import {BalancePresentation} from '../components/ProviderBalance';
import { WidgetBoard } from '../components/WidgetBoard';
import { WorkLogCard } from '../components/WorkLogPanel';
import { SpendLedger } from '../components/SpendLedger';
import type { CatalogResult } from '../utils/gemini';
import { ApiConsole } from '../components/ApiConsole';
import { GeminiLiveProfileManager } from '../components/GeminiLiveProfileManager';
import { GeminiKeyTierSetting } from '../components/TaiPaidCloudSettings';

interface Props {
  onOpenConnections?:()=>void;
  apiKey: string;
  onKeyChange?: (key: string) => void;
  onCatalog?: (cat: CatalogResult) => void;
  spendTotal?: number;
  onResetSpend?: () => void;
  onSetSpend?: (v: number) => void;
  sessionSpend?: number;
  openaiKey?: string;
}

export function GeminiAccount({ apiKey, spendTotal = 0, onResetSpend, onSetSpend, sessionSpend = 0, onOpenConnections }: Props) {
  return (
    /* ── v5.2.7.2 · THE WHOLE TAB IS A BOARD ─────────────────────────────
       v5.2.7 gave this page the shared panels on a board and left its own
       provider cards inside `.acct-page`, a two-column grid — so the board was
       a CHILD of that grid and could never be wider than half the page. That is
       the right-justified column with dead space beside it. Every card is a
       widget now and the board IS the page. */
    <WidgetBoard
      storageKey={accountBoardKey('gemini')}
      widgets={accountSpine([
        ...providerOperatorWidgets('gemini', apiKey, onOpenConnections),
        // v6.8.8.7 s3 (L1.4): his word on this key's tier, one setting he can see (TIA's paid deep brain sends it).
        { id:'gemini-key-tier', title:'Key tier', defaultSpan:6, node:<GeminiKeyTierSetting/> },
        { id:'gemini-live-profiles', title:'TAI Live · Free / Paid accounts', defaultSpan:12, node:<GeminiLiveProfileManager onManagePaid={onOpenConnections}/> },
        {id:'spend-ledger',title:'Provider spend',defaultSpan:6,node:<SpendLedger session={[{label:'Gemini',value:sessionSpend,tint:'#3b82f6'}]} allTime={[{label:'Gemini',value:spendTotal,tint:'#3b82f6',onSet:onSetSpend}]} onReset={onResetSpend} subtitle="LocAI recorded usage; separate from provider balance."/>},
        {id:'provider-balance',title:'Available balance',defaultSpan:6,node:<BalancePresentation source="Gemini · AI Studio Billing" unsupported="Balance is not exposed by the supported API"/>},
        
        
          
          
        { id: 'api-console', title: 'API Console', defaultSpan: 12,
          node: <ApiConsole provider="gemini" apiKey={apiKey} proxyPrefix="/gemini" hostLabel="generativelanguage.googleapis.com" /> },
        { id: 'work-log', title: 'Work log', defaultSpan: 6, node: (
          <WorkLogCard provider="gemini" />
        ) },
        
          
          
          
      ])}
    />
  );
}
