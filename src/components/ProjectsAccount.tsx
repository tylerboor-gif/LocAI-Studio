import { WidgetBoard } from './WidgetBoard';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { SystemPromptCard } from './SystemPromptCard';
import { MemoryManager } from './MemoryManager';
export function ProjectsAccountPage() {
  return <WidgetBoard storageKey="locai-acct-layout-projects-v1" widgets={[
    { id: 'intro', title: 'Projects', defaultSpan: 12, node: <div className="card"><div className="card-title">Your workspace, across models</div><p>Project files, conversations, and decisions stay together. Manage provider keys on each provider’s Account page. Request Trace below shows individual requests and their costs.</p><p>Capacity: 50 shared Projects, 50 chats per provider in each Project. Stored work is included in model context only when selected by the workspace’s context policy.</p></div> },
    { id: 'system', title: 'Core system prompts', defaultSpan: 6, node: <SystemPromptCard provider="xai" label="Project responders" /> },
    { id: 'memory', title: 'Memory', defaultSpan: 6, node: <MemoryManager /> },
    { id: 'diagnostics', title: 'Diagnostics', defaultSpan: 12, node: <DiagnosticsPanel /> },
  ]} />;
}
