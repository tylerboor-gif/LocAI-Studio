/** Top of the existing status label, in viewport CSS pixels. Header safety wins if a rim reaches it. */
export function horizonStatusTop(centerY:number,radius:number,labelHeight:number,headerBottom:number):number {
  return Math.max(headerBottom+8,centerY-radius-labelHeight-8);
}
