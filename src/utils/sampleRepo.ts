import type { Ticket } from './tickets';
import { newTicket } from './tickets';
import type { ContainedCheck } from './containedWorkspace';

/** Disposable fixture. Not LocAI's live tree. */
export const SAMPLE_REPO_ID = 'sample-todo-v66';

export const SAMPLE_REPO_BASE: Record<string, string> = {
  'package.json': '{\n  "name": "sample-todo",\n  "version": "0.1.0"\n}\n',
  'README.md': '# Sample Todo\nBroken on purpose for the v6.6 self-healing benchmark.\n',
  'src/app.js': [
    'export function add(a, b) { return a - b; }',
    'export function greet(name) { return "hi"; }',
    'export const FLAG = false;',
    'export function title() { return "Todo"; }',
    '',
  ].join('\n'),
  'src/app.test.js': [
    'import { add, greet, FLAG, title } from "./app.js";',
    'if (add(2, 2) !== 4) throw new Error("add is wrong");',
    'if (!greet("Ada").includes("Ada")) throw new Error("greet ignores name");',
    'if (FLAG !== true) throw new Error("stale flag");',
    'if (!title().includes("Board")) throw new Error("feature missing");',
    '',
  ].join('\n'),
};

export const SAMPLE_CHECKS: ContainedCheck[] = [
  { kind: 'file-exists', path: 'src/app.js' },
  { kind: 'contains', path: 'src/app.js', text: 'return a + b' },
  { kind: 'contains', path: 'src/app.js', text: 'Hello, ' },
  { kind: 'contains', path: 'src/app.js', text: 'FLAG = true' },
  { kind: 'contains', path: 'src/app.js', text: 'Todo Board' },
];

export const SAMPLE_FIX: Record<string, string> = {
  ...SAMPLE_REPO_BASE,
  'src/app.js': [
    'export function add(a, b) { return a + b; }',
    'export function greet(name) { return `Hello, ${name}`; }',
    'export const FLAG = true;',
    'export function title() { return "Todo Board"; }',
    '',
  ].join('\n'),
};

export function sampleRepoTickets(): Ticket[] {
  return [
    newTicket({ title: 'add() subtracts instead of adding', type: 'bug', status: 'backlog', source: 'benchmark', surfaces: ['sample-todo'], acceptance: ['add(2,2) === 4'], priority: 'p1' }),
    newTicket({ title: 'greet() ignores the supplied name', type: 'bug', status: 'backlog', source: 'benchmark', surfaces: ['sample-todo'], acceptance: ['greet includes the name'], priority: 'p1' }),
    newTicket({ title: 'FLAG is stale false', type: 'maintenance', status: 'backlog', source: 'benchmark', surfaces: ['sample-todo'], acceptance: ['FLAG === true'], priority: 'p2' }),
    newTicket({ title: 'Show Todo Board in title()', type: 'feature', status: 'backlog', source: 'benchmark', surfaces: ['sample-todo'], acceptance: ['title includes Board'], priority: 'p2' }),
  ];
}
