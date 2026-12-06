/**
 * Resolve the tab a WAI-ARIA tablist should move to for a keyboard event, skipping disabled
 * tabs. Returns null when the key is not part of the tablist pattern, or when no tab is
 * enabled, so the caller can leave the event alone. Mirrors content-site's
 * `getTablistTargetIndex`, with disabled tabs added.
 */
export const getTablistTargetIndex = (
  key: string,
  currentIndex: number,
  enabled: readonly boolean[]
): number | null => {
  const count = enabled.length;
  if (!enabled.some(Boolean)) return null;
  const step = (from: number, delta: 1 | -1): number => {
    let index = from;
    do index = (index + delta + count) % count;
    while (!enabled[index]);
    return index;
  };
  if (key === "ArrowRight" || key === "ArrowDown") return step(currentIndex, 1);
  if (key === "ArrowLeft" || key === "ArrowUp") return step(currentIndex, -1);
  if (key === "Home") return step(count - 1, 1);
  if (key === "End") return step(0, -1);
  return null;
};
