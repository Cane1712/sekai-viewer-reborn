import { onMount } from "svelte";

/**
 * The current time, ticking every `intervalMs`; null until the view is mounted, so the server
 * render and hydration never disagree about times and countdowns. Call during component setup.
 */
export const useNow = (intervalMs = 30_000): { readonly current: number | null } => {
  let now = $state<number | null>(null);
  onMount(() => {
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), intervalMs);
    return () => clearInterval(timer);
  });
  return {
    get current() {
      return now;
    }
  };
};
