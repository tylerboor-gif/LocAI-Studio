// ── hubFixtures.ts (v6.5.1) — $0 FAULT INJECTION ─────────────────────────────
// Simulated provider outcomes. No network. No spend.

export type FixtureKind =
  | 'provider-unavailable'
  | 'invalid-config'
  | 'timeout'
  | 'empty-completion'
  | 'truncated'
  | 'missing-tool'
  | 'broken-artifact'
  | 'verifier-fail'
  | 'repair-fail'
  | 'repair-success'
  | 'spend-ceiling'
  | 'cancelled'
  | 'tool-narration';

export interface FixtureOutcome {
  kind: FixtureKind;
  failureClass: string;
  text: string;
  finishReason?: string;
  toolCalls: number;
  throwMessage?: string;
}

export const FAULT_FIXTURES: Record<FixtureKind, FixtureOutcome> = {
  'provider-unavailable': {
    kind: 'provider-unavailable', failureClass: 'provider-unavailable',
    text: '', toolCalls: 0, throwMessage: 'model not found: grok-unavailable-fixture',
  },
  'invalid-config': {
    kind: 'invalid-config', failureClass: 'invalid-config',
    text: '', toolCalls: 0, throwMessage: 'max_tokens must be greater than thinking.budget_tokens',
  },
  timeout: {
    kind: 'timeout', failureClass: 'timeout',
    text: '', toolCalls: 0, throwMessage: 'Request timed out after 60s',
  },
  'empty-completion': {
    kind: 'empty-completion', failureClass: 'empty-completion',
    text: '', toolCalls: 0, finishReason: 'empty',
  },
  truncated: {
    kind: 'truncated', failureClass: 'truncated',
    text: 'The grouping 2+2+3 is valid for 7/8 because', toolCalls: 0, finishReason: 'length',
  },
  'missing-tool': {
    kind: 'missing-tool', failureClass: 'missing-tool',
    text: '', toolCalls: 0, throwMessage: 'missing tool web_search is not available on this model',
  },
  'broken-artifact': {
    kind: 'broken-artifact', failureClass: 'verification',
    text: '<html><script src="https://cdn.example/app.js"></script></html>', toolCalls: 0,
  },
  'verifier-fail': {
    kind: 'verifier-fail', failureClass: 'verification',
    text: '<html><body>no metronome</body></html>', toolCalls: 0,
  },
  'repair-fail': {
    kind: 'repair-fail', failureClass: 'verification',
    text: '<html><body>still broken</body></html>', toolCalls: 0,
  },
  'repair-success': {
    kind: 'repair-success', failureClass: '',
    text: 'ok', toolCalls: 0,
  },
  'spend-ceiling': {
    kind: 'spend-ceiling', failureClass: 'spend-ceiling',
    text: '', toolCalls: 0, throwMessage: 'job ceiling reached',
  },
  cancelled: {
    kind: 'cancelled', failureClass: 'cancelled',
    text: '', toolCalls: 0, throwMessage: 'The user aborted the request',
  },
  'tool-narration': {
    kind: 'tool-narration', failureClass: 'empty-completion-tool-narration',
    text: "I'll inspect the manuscript and then report.", toolCalls: 1,
  },
};

export function brokenInteractiveFiles(): Array<{ name: string; text: string }> {
  return [
    { name: 'index.html', text: '<html><head></head><body><script src="https://cdn.example/app.js"></script></body></html>' },
  ];
}

export function validOddMeterFiles(): Array<{ name: string; text: string }> {
  return [
    {
      name: 'index.html',
      text: `<!doctype html><html><head><title>Odd meter</title></head>
<body>
  <label>Meter <select id="meter"><option>5/8</option><option>7/8</option><option>9/8</option><option>11/8</option></select></label>
  <label>Grouping <input id="group" value="2+2+3"></label>
  <label>Tempo <input id="tempo" type="number" value="120"></label>
  <button id="start">Start</button>
  <button id="stop">Stop</button>
  <script src="app.js"></script>
</body></html>`,
    },
    { name: 'app.js', text: "document.getElementById('start').onclick=()=>{};document.getElementById('stop').onclick=()=>{};" },
    { name: 'styles.css', text: 'body{margin:0}' },
  ];
}
