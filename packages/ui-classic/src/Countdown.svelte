<!-- Days, hours, minutes and seconds as dark digit blocks with labels above, ticking every
     second; `children` replaces the clock once the end time has passed. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    /** End time, as a Date or epoch milliseconds. */
    to: Date | number;
    labels?: { day: string; hour: string; minute: string; second: string };
    /** Accessible name of the whole clock. */
    ariaLabel?: string;
    /** Shown instead of the clock after the end time. */
    children?: Snippet;
    onend?: () => void;
    class?: string;
  };

  let {
    to,
    labels = { day: "Days", hour: "Hours", minute: "Minutes", second: "Seconds" },
    ariaLabel,
    children,
    onend,
    class: className = ""
  }: Props = $props();

  let now = $state(Date.now());
  const end = $derived(typeof to === "number" ? to : to.getTime());
  const remaining = $derived(Math.max(0, end - now));
  const ended = $derived(remaining <= 0);

  const parts = $derived.by(() => {
    const totalSeconds = Math.floor(remaining / 1000);
    return [
      { unit: "day", label: labels.day, value: Math.floor(totalSeconds / 86_400) },
      { unit: "hour", label: labels.hour, value: Math.floor(totalSeconds / 3_600) % 24 },
      { unit: "minute", label: labels.minute, value: Math.floor(totalSeconds / 60) % 60 },
      { unit: "second", label: labels.second, value: totalSeconds % 60 }
    ];
  });

  const digits = (value: number): string[] => String(value).padStart(2, "0").split("");

  // One clock per end time: a new `to` (the next event, or a reused component) restarts it, and
  // `onend` fires once when the clock reaches each end time.
  $effect(() => {
    const deadline = end;
    now = Date.now();
    const timer = window.setInterval(() => {
      const current = Date.now();
      now = current;
      if (current >= deadline) {
        window.clearInterval(timer);
        onend?.();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  });
</script>

{#if ended}
  {@render children?.()}
{:else}
  <div class={["cv-countdown", className]} role="timer" aria-label={ariaLabel}>
    {#each parts as part, index (part.unit)}
      {#if index > 0}
        <span class="cv-countdown__separator" aria-hidden="true"></span>
      {/if}
      <span class="cv-countdown__part">
        <span class="cv-countdown__label">{part.label}</span>
        <span class="cv-countdown__digits" aria-hidden="true">
          {#each digits(part.value) as digit, digitIndex (digitIndex)}
            <span class="cv-countdown__digit">{digit}</span>
          {/each}
        </span>
        <span class="cv-countdown__sr">{part.value} {part.label}</span>
      </span>
    {/each}
  </div>
{/if}

<style>
  .cv-countdown {
    display: inline-flex;
    align-items: flex-end;
    gap: 0.5rem;
    font-family: var(--cv-font-family);
  }
  .cv-countdown__part {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
  }
  .cv-countdown__label {
    font-size: 0.75rem;
    line-height: 1.66;
    letter-spacing: 0.03333em;
    color: var(--cv-text-secondary);
    text-transform: uppercase;
  }
  .cv-countdown__digits {
    display: inline-flex;
    gap: 0.125rem;
  }
  .cv-countdown__digit {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 2rem;
    height: 3rem;
    border-radius: var(--cv-radius, 4px);
    background: #0f181a;
    color: #fff;
    font-size: 1.5rem;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    box-shadow: var(--cv-shadow-1);
  }
  .cv-countdown__digit::after {
    content: "";
    position: absolute;
    inset-inline: 0;
    top: 50%;
    height: 1px;
    background: rgb(255 255 255 / 0.18);
  }
  .cv-countdown__separator {
    display: inline-flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.5rem;
    height: 3rem;
  }
  .cv-countdown__separator::before,
  .cv-countdown__separator::after {
    content: "";
    width: 0.3rem;
    height: 0.3rem;
    border-radius: 50%;
    background: #0f181a;
  }
  :global(.dark) .cv-countdown__separator::before,
  :global(.dark) .cv-countdown__separator::after {
    background: var(--cv-text-secondary);
  }
  .cv-countdown__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
