import { onMount } from "svelte";

/**
 * The current time for countdowns: `initial` (the time the page was loaded on the server) until
 * the view is mounted, so the server render and hydration agree; then the browser's clock,
 * ticking every `intervalMs`. Call during component setup.
 */
export const useClock = (
  initial: () => number,
  intervalMs = 30_000
): { readonly current: number } => {
  let now = $state<number | null>(null);
  onMount(() => {
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), intervalMs);
    return () => clearInterval(timer);
  });
  return {
    get current() {
      return now ?? initial();
    }
  };
};
