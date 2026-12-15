<!-- Decided in the browser after hydration, so the server render and a cached page never show a
     stale status. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { toTime, type TimeValue } from "./time.js";

  export type StatusChipLabels = { upcoming: string; ongoing: string; ended: string };

  type Props = {
    startAt: TimeValue | null;
    endAt: TimeValue | null;
    labels: StatusChipLabels;
  };

  let { startAt, endAt, labels }: Props = $props();

  let now = $state<number | null>(null);
  onMount(() => {
    now = Date.now();
  });

  const status = $derived.by((): keyof StatusChipLabels | null => {
    if (now === null) return null;
    const start = toTime(startAt);
    const end = toTime(endAt);
    if (start !== null && now < start) return "upcoming";
    if (end !== null && now >= end) return "ended";
    return start !== null ? "ongoing" : null;
  });
</script>

{#if status}
  <span
    class={[
      "cv-chip cv-chip--small self-start",
      status === "ongoing" && "cv-chip--primary",
      status === "ended" && "cv-chip--outlined"
    ]}
    data-status={status}><span class="cv-chip__label">{labels[status]}</span></span
  >
{/if}
