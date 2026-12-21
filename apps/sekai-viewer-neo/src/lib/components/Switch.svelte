<script lang="ts">
  // An on/off setting (WAI-ARIA switch): the whole row toggles it with a click, Enter or Space.
  import { hit } from "#lib/motion/hit.js";

  let {
    label,
    hint,
    checked,
    disabled = false,
    onchange
  }: {
    label: string;
    hint?: string;
    checked: boolean;
    /** Does not apply now: drawn faded, and the hint says why. */
    disabled?: boolean;
    onchange: (checked: boolean) => void;
  } = $props();
</script>

<button
  type="button"
  role="switch"
  aria-checked={checked}
  {disabled}
  class="press flex min-h-12 w-full items-center gap-3 bg-surf px-3 py-2 text-left enabled:hover:text-hi disabled:cursor-not-allowed disabled:opacity-50"
  use:hit
  onclick={() => onchange(!checked)}
>
  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="text-sm font-bold">{label}</span>
    {#if hint}<span class="text-xs text-muted">{hint}</span>{/if}
  </span>
  <!-- The track, with a note for the knob: off, a quiet track and a light note at the start;
       on, the brand track and a dark note at the end. -->
  <span
    class={[
      "chamfer relative h-7 w-13 shrink-0 transition-colors duration-(--dur-quick)",
      checked ? "bg-brand" : "bg-line2"
    ]}
    aria-hidden="true"
  >
    <span
      class={[
        "chamfer absolute top-1 left-1 h-5 w-6 transition-transform duration-(--dur-layer) ease-(--m-ease-spring) [--cut:5px]",
        checked ? "translate-x-5 bg-brand-fg" : "bg-surf"
      ]}
    ></span>
  </span>
</button>
