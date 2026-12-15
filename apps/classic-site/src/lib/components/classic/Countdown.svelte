<!-- The class names carry a `cv-` prefix because daisyUI's global `.countdown > *` rule (1em
     high, clipped) squashes the digit blocks. Below 600 px the blocks shrink so the clock fits
     beside a detail row label at 375 px. -->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { countdownParts, toTime, type TimeValue } from "./time.js";

  type Props = {
    end: TimeValue;
    labels: { day: string; hour: string; minute: string; second: string };
    /** Shown instead of the clock once `end` has passed. */
    children?: Snippet;
  };

  let { end, labels, children }: Props = $props();

  let now = $state(Date.now());
  onMount(() => {
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  const parts = $derived(countdownParts(toTime(end) ?? 0, now));
  const units = $derived(
    parts
      ? [
          { value: parts.days, label: labels.day },
          { value: parts.hours, label: labels.hour },
          { value: parts.minutes, label: labels.minute },
          { value: parts.seconds, label: labels.second }
        ]
      : []
  );
</script>

{#if parts}
  <div
    class="cv-flip-countdown"
    role="timer"
    aria-live="off"
    aria-label={units.map((unit) => `${unit.value} ${unit.label}`).join(", ")}
  >
    {#each units as unit, index (index)}
      {#if index > 0}<span class="cv-flip-countdown__separator" aria-hidden="true">:</span>{/if}
      <span class="cv-flip-countdown__unit" aria-hidden="true">
        <span class="cv-flip-countdown__label">{unit.label}</span>
        <span class="cv-flip-countdown__digits">
          {#each String(unit.value).padStart(2, "0").split("") as digit, digitIndex (digitIndex)}
            <span class="cv-flip-countdown__digit">{digit}</span>
          {/each}
        </span>
      </span>
    {/each}
  </div>
{:else if children}
  {@render children()}
{/if}

<style>
  .cv-flip-countdown {
    --cv-flip-width: 2rem;
    --cv-flip-height: 3rem;
    --cv-flip-font: 1.5rem;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: flex-end;
    gap: 4px;
    font-family: var(--cv-font-family);
    line-height: normal;
    text-align: center;
    white-space: nowrap;
    overflow-wrap: normal;
  }

  @media (max-width: 599.95px) {
    .cv-flip-countdown {
      --cv-flip-width: 1.375rem;
      --cv-flip-height: 2.25rem;
      --cv-flip-font: 1.125rem;
      gap: 2px;
    }
  }

  .cv-flip-countdown__unit {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .cv-flip-countdown__label {
    color: var(--cv-text-secondary);
    font-size: 0.75rem;
    line-height: 1;
  }

  .cv-flip-countdown__digits {
    display: inline-flex;
    gap: 2px;
  }

  .cv-flip-countdown__digit {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--cv-flip-width);
    height: var(--cv-flip-height);
    border-radius: 4px;
    background: #202020;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
    color: #fff;
    font-size: var(--cv-flip-font);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }

  /* The flip seam across the middle of each block. */
  .cv-flip-countdown__digit::after {
    content: "";
    position: absolute;
    inset-inline: 0;
    top: 50%;
    height: 1px;
    background: rgb(255 255 255 / 0.15);
  }

  .cv-flip-countdown__separator {
    align-self: flex-end;
    padding: 0 2px;
    color: var(--cv-text-secondary);
    font-size: var(--cv-flip-font);
    line-height: var(--cv-flip-height);
  }
</style>
