/** Bounded owner-popover geometry. A size describes content, never a provider/page. */
export const POPOVER_WIDTH = { compact: 240, standard: 320, form: 420, wide: 560 } as const;
export type PopoverSize = keyof typeof POPOVER_WIDTH;
export function placeOwnerPopover(anchor: {left:number;top:number;bottom:number;height:number}, panelHeight:number, viewport:{width:number;height:number}, size:PopoverSize='standard') {
  const pad=12,gap=6,width=Math.min(POPOVER_WIDTH[size],Math.max(0,viewport.width-pad*2));
  const height=Math.min(panelHeight||560,560,Math.max(0,viewport.height-pad*2));
  const below=Math.max(0,viewport.height-anchor.bottom-pad-gap),above=Math.max(0,anchor.top-pad-gap);
  const flip=below<height&&above>below,maxHeight=Math.min(height,flip?above:below);
  const left=Math.max(pad,Math.min(anchor.left,viewport.width-pad-width));
  const top=Math.max(pad,Math.min(flip?anchor.top-gap-maxHeight:anchor.bottom+gap,viewport.height-pad-maxHeight));
  return {left,top,width,maxHeight,boxSizing:'border-box' as const};
}
/**
 * v6.8.3.3 #4 — the viewport a workspace popover may use: the window minus the settings rail the shell currently
 * RESERVES (`--rail-w` on .app-shell: its width while pinned, 0 while the rail is an overlay). Before this, popovers
 * clamped to the full window and could open beneath a pinned rail.
 */
export function workspaceViewport(from: Element | null | undefined): { width: number; height: number } {
  const width = (typeof document !== 'undefined' && document.documentElement?.clientWidth) || (typeof window !== 'undefined' ? window.innerWidth : 0);
  const height = typeof window !== 'undefined' ? window.innerHeight : 0;
  if (typeof getComputedStyle !== 'function') return { width, height };
  const shell = from?.closest?.('.app-shell');
  const reserved = shell ? parseFloat(getComputedStyle(shell).getPropertyValue('--rail-w')) : 0;
  return { width: Math.max(0, width - (Number.isFinite(reserved) ? reserved : 0)), height };
}

/** Layout changes can reserve rail space without resizing the browser window. */
export function observeWorkspaceLayout(from: Element | null, place: () => void): () => void {
  /* React test-renderer host refs are not DOM Elements and do not implement `closest`. In a browser this is a real Element;
     guard the optional host method so a non-DOM mount can still exercise the popover action without a fake event target. */
  const shell = from?.closest?.('.app-shell') ?? document.querySelector('.app-shell');
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
  const workspace = shell?.querySelector('.main-content');
  if (workspace) observer?.observe(workspace);
  if (from) observer?.observe(from);
  const mutation = typeof MutationObserver === 'undefined' ? null : new MutationObserver(place);
  if (shell) mutation?.observe(shell, { attributes: true, attributeFilter: ['data-rail', 'style', 'class'] });
  return () => { observer?.disconnect(); mutation?.disconnect(); };
}
