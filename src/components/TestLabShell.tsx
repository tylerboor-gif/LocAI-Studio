import type { ReactNode } from "react";
import { TestLabGreeting } from "./TestLabGreeting";
import { LocalSurfaceHeader } from "./LocalSurfaceHeader";
/** Layout only. Each experiment owns its controls and lifecycle; the shell grants no authority.
 *  v6.8.2 Lane A/F — the page title and experiment navigation live in the CANONICAL page-header row
 *  (StudioPageHeader + LocalSurfaceHeader). No body header competes with it, so nothing can overlap it:
 *  the experiment pane simply begins below the page header in normal flow. */
export function TestLabShell({
  experiments,
  selected,
  status,
  onSelect,
  active = true,
  actions,
  immersive = false,
  children,
}: {
  experiments: ReadonlyArray<{ id: string; name: string; description: string }>;
  selected: string;
  status: string;
  onSelect: (id: string) => void;
  active?: boolean;
  /** Visible owner lifecycle actions for the page (e.g. Bundle experiments). */
  actions?: ReactNode;
  /** v6.8.3.1 G-01 — the experiment owns the whole canvas (TAI stage): no boxed pane, no duplicate details aside. */
  immersive?: boolean;
  children: ReactNode;
}) {
  const experiment = experiments.find((e) => e.id === selected);
  return (
    <section className="test-lab" aria-label="Test Lab" data-workspace-root="test-lab" data-workspace-scroll>
      <LocalSurfaceHeader title="Test Lab" label="Test Lab experiments" surface="test-lab" active={active} readout={<TestLabGreeting anchored={immersive}/>}>
        {experiments.map((e) => (
          <button key={e.id} role="tab" aria-selected={selected === e.id} className={selected === e.id ? "on" : ""} data-tl-experiment={e.id} onClick={() => onSelect(e.id)}>
            {e.name}
          </button>
        ))}
      </LocalSurfaceHeader>
      {/* One stable tree for both modes: the aside is the only conditional child, so <main> (and the single
          TAI canvas inside it) keeps its position and is never remounted when the owner switches experiments. */}
      <div className={`tl-layout${immersive ? " tl-immersive" : ""}`} data-tl-immersive={immersive || undefined}>
        {!immersive && (
          <aside className="pane-glass tl-experiments" aria-label="Experiment details">
            <h2 className="tl-aside-title">{experiment?.name}</h2>
            <p>{experiment?.description}</p>
            <dl>
              <dt>Lifecycle</dt>
              <dd>{status}</dd>
              <dt>Production authority</dt>
              <dd>None · experiment only</dd>
            </dl>
            <p className="tl-aside-note">Separate from Test Bench qualification and Decision Lab auditions.</p>
            {actions}
          </aside>
        )}
        <main className={immersive ? "tl-workspace tl-stage-host" : "pane-glass tl-workspace"}
          data-tl-scroll={immersive ? true : undefined} data-tl-view={selected}
          tabIndex={immersive ? 0 : undefined} aria-label={immersive ? `${experiment?.name ?? 'Test Lab'} workspace` : undefined}>
          {immersive && <div className="tai-layout-anchor" aria-hidden="true"><span data-tai-stage-anchor /></div>}
          {children}
        </main>
      </div>
    </section>
  );
}
