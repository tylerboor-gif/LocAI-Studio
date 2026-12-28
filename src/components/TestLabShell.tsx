import type { ReactNode } from "react";
import { StartBriefCard } from './tai/TaiMiniConversation';   // v6.8.8.9 s5 (B2)
import { TestLabGreeting } from "./TestLabGreeting";
import { LocalSurfaceHeader } from "./LocalSurfaceHeader";
import { FocusStagePill } from './FocusStagePill';   // v6.9 s4 (Gate C2)
/** Layout only, for TIA's pages (v6.8.8.3 Gate B; before, the Hub's Test Lab).
 *  The page title is the canonical page-header row's (StudioPageHeader); this publishes into it through the shared
 *  LocalSurfaceHeader. The Companion's header row carries the rotating greeting, exactly as before; every other page
 *  has the header alone (the sidebar is the navigation, so there are no tabs).
 *  One stable tree for every page: <main> (and the single TIA canvas inside it) keeps its position and is never
 *  remounted when Ty moves between her pages. */
export function TestLabShell({ view, name, companion, active = true, children }: {
  /** The view id shown (`tai-companion`, `tai-today`, …). */
  view: string;
  name: string;
  /** The Companion page (the stage). */
  companion: boolean;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="test-lab" aria-label={name} data-workspace-root="test-lab" data-workspace-scroll>
      <LocalSurfaceHeader label={name} surface="test-lab" active={active} lead={companion ? <FocusStagePill /> : undefined} readout={companion ? <TestLabGreeting anchored /> : undefined}>{null}</LocalSurfaceHeader>
      <div className="tl-layout tl-immersive" data-tl-immersive>
        <main className="tl-workspace tl-stage-host" data-tl-scroll data-tl-view={view} tabIndex={0} aria-label={`${name} workspace`}>
          <div className="tai-layout-anchor" aria-hidden="true"><span data-tai-stage-anchor /></div>
          {companion && <StartBriefCard where="companion" />}
          {children}
        </main>
      </div>
    </section>
  );
}
