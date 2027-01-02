// ── VersionBadge.tsx (v6.9 session 7, B5; Ty) — LocAI's version in the top bar: two numbers, and one shimmer after First Light ──
// The bar says the release (v6.9) whichever build of it runs; About LocAI, the release notes and this badge's own title say the whole
// version. As First Light gives way to her stage a light passes over the badge once. The top bar is quiet on the front door (.45),
// so it comes up for the moment the shimmer takes and goes quiet again (103-v69-stage.css). With little motion the badge glows
// once instead, and nothing crosses it.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { firstLight, littleMotion, subscribeFirstLight } from '../utils/firstLight';

/** "6.9.0" → "v6.9". Pure. */
export const shortVersion = (version: string): string => `v${version.split('.').slice(0, 2).join('.')}`;
/** The film's dissolve (.85 s), the light crossing (1.4 s), and a breath. */
export const SHIMMER_MS = 2600;

export function VersionBadge({ version, onOpen }: { version: string; onOpen: () => void }) {
  const settled = useSyncExternalStore(subscribeFirstLight, () => firstLight().settled, () => 0), seen = useRef(settled);
  const [shimmer, setShimmer] = useState<'sweep' | 'glow' | null>(null);
  useEffect(() => {
    if (settled === seen.current) return;
    seen.current = settled; setShimmer(littleMotion() ? 'glow' : 'sweep');
    const t = setTimeout(() => setShimmer(null), SHIMMER_MS); return () => clearTimeout(t);
  }, [settled]);
  return <span className="studio-version" data-shimmer={shimmer ?? undefined} onClick={onOpen} title={`LocAI ${version} · release notes`}>{shortVersion(version)}</span>;
}
