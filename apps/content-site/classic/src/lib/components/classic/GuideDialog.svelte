<!-- A step-by-step guide the visitor opens; never shown as a first-visit popup. -->
<script lang="ts" module>
  export type GuideStep = {
    icon: string;
    title: string;
    description: string;
    link?: { label: string; href: string };
  };

  export type GuideDialogLabels = {
    /** Template with `{current}` and `{total}`. */
    progress: string;
    previous: string;
    next: string;
    finish: string;
    close: string;
  };
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Dialog } from "@platform/ui-classic";

  type Props = {
    open: boolean;
    title: string;
    steps: readonly GuideStep[];
    labels: GuideDialogLabels;
  };

  let { open = $bindable(false), title, steps, labels }: Props = $props();

  let index = $state(0);
  // Every opening starts at the first step.
  $effect.pre(() => {
    if (open) index = 0;
  });
  const step = $derived(steps[Math.min(index, steps.length - 1)]);
  const last = $derived(index >= steps.length - 1);
  const progress = $derived(
    labels.progress.replace("{current}", String(index + 1)).replace("{total}", String(steps.length))
  );
</script>

<Dialog bind:open {title} maxWidth="xs" fullWidth>
  {#if step}
    <div class="flex flex-col items-center gap-2 text-center" aria-live="polite">
      <span class="cv-caption cv-text-secondary">{progress}</span>
      <Icon icon={step.icon} width="40" height="40" class="cv-color-primary" aria-hidden="true" />
      <h3 class="cv-h6 m-0">{step.title}</h3>
      <p class="cv-body2 cv-text-secondary m-0">{step.description}</p>
      {#if step.link}
        <a
          class="cv-link cv-link--primary cv-body2"
          href={step.link.href}
          onclick={() => (open = false)}>{step.link.label}</a
        >
      {/if}
    </div>
  {/if}
  {#snippet actions()}
    <button type="button" class="cv-button" onclick={() => (open = false)}>{labels.close}</button>
    <span class="flex-1"></span>
    <button type="button" class="cv-button" disabled={index === 0} onclick={() => (index -= 1)}>
      {labels.previous}
    </button>
    {#if last}
      <button type="button" class="cv-button cv-button--contained" onclick={() => (open = false)}>
        {labels.finish}
      </button>
    {:else}
      <button type="button" class="cv-button cv-button--contained" onclick={() => (index += 1)}>
        {labels.next}
      </button>
    {/if}
  {/snippet}
</Dialog>
