<!-- MUI Accordion: a paper with a summary button that expands its details. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { Snippet } from "svelte";
  import Collapse from "./Collapse.svelte";
  import { classicIcon } from "./icons";

  type Props = {
    expanded?: boolean;
    /** Plain summary text; use the `summary` snippet for richer content. */
    title?: string;
    summary?: Snippet;
    onchange?: (expanded: boolean) => void;
    disabled?: boolean;
    outlined?: boolean;
    /** Heading level wrapping the summary button, for the page outline. */
    headingLevel?: 2 | 3 | 4 | 5 | 6;
    class?: string;
    children?: Snippet;
  };

  let {
    expanded = $bindable(false),
    title,
    summary,
    onchange,
    disabled = false,
    outlined = false,
    headingLevel = 3,
    class: className = "",
    children
  }: Props = $props();

  const id = $props.id();

  const toggle = (): void => {
    expanded = !expanded;
    onchange?.(expanded);
  };
</script>

<div
  class={[
    "cv-accordion",
    expanded && "cv-accordion--expanded",
    outlined && "cv-accordion--outlined",
    className
  ]}
>
  <svelte:element this={`h${headingLevel}`} style="margin: 0; font: inherit">
    <button
      type="button"
      class="cv-accordion-summary"
      id={`${id}-summary`}
      aria-expanded={expanded}
      aria-controls={`${id}-details`}
      {disabled}
      onclick={toggle}
    >
      <span class="cv-accordion-summary__content">
        {#if summary}{@render summary()}{:else}{title}{/if}
      </span>
      <span class="cv-accordion-summary__icon" aria-hidden="true">
        <Icon icon={classicIcon("mdi:chevron-down")} />
      </span>
    </button>
  </svelte:element>
  <Collapse open={expanded} id={`${id}-details`} role="region" ariaLabelledby={`${id}-summary`}>
    <div class="cv-accordion-details">{@render children?.()}</div>
  </Collapse>
</div>
