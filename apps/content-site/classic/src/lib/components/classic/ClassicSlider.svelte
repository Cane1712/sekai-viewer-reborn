<script lang="ts">
  type Props = {
    value: number;
    min?: number;
    max: number;
    step?: number;
    marks?: readonly { value: number; label: string }[];
    onchange?: (value: number) => void;
    ariaLabel?: string;
    ariaLabelledby?: string;
    id?: string;
    class?: string;
  };

  let {
    value = $bindable(),
    min = 0,
    max,
    step = 1,
    marks = [],
    onchange,
    ariaLabel,
    ariaLabelledby,
    id,
    class: className = ""
  }: Props = $props();

  const span = $derived(Math.max(max - min, 1));
  const percent = (at: number): number => ((Math.min(Math.max(at, min), max) - min) / span) * 100;
  let active = $state(false);
</script>

<div class={["relative w-full", marks.length > 0 && "pb-6", className]}>
  <input
    {id}
    class="cv-slider"
    type="range"
    {min}
    {max}
    {step}
    {value}
    aria-label={ariaLabel}
    aria-labelledby={ariaLabelledby}
    style:--cv-slider-fill={`${percent(value)}%`}
    oninput={(event) => {
      value = Number(event.currentTarget.value);
      onchange?.(value);
    }}
    onpointerenter={() => (active = true)}
    onpointerleave={() => (active = false)}
    onfocus={() => (active = true)}
    onblur={() => (active = false)}
  />
  {#if active}
    <span
      class="cv-tooltip pointer-events-none absolute -top-6 -translate-x-1/2"
      style:left={`calc(${percent(value)}% + ${10 - percent(value) * 0.2}px)`}
      aria-hidden="true">{value}</span
    >
  {/if}
  {#each marks as mark (mark.value)}
    <span
      class={[
        "cv-body2 pointer-events-none absolute bottom-0 -translate-x-1/2 whitespace-nowrap",
        mark.value <= value ? "cv-text-primary" : "cv-text-secondary"
      ]}
      style:left={`calc(${percent(mark.value)}% + ${10 - percent(mark.value) * 0.2}px)`}
      >{mark.label}</span
    >
  {/each}
</div>
