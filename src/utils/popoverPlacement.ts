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
