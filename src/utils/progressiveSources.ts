/** Number of consecutive source wells that should be visible right now. */
export function progressiveSourceCount(values: readonly string[], capacity: number): number {
  const limit = Math.max(0, Math.floor(capacity));
  if (!limit) return 0;
  for (let index = 0; index < limit; index += 1) {
    if (!values[index]) return index + 1;
  }
  return limit;
}
