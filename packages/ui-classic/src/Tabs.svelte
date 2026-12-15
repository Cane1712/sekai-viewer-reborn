<!-- MUI Tabs: a tab list with the sliding 2px indicator; standard, scrollable or full width. -->
<script lang="ts" module>
  export type ClassicTab = {
    value: string;
    /** Text of the tab; also its accessible name unless `content` renders other text. */
    label: string;
    /**
     * Renders the label in place of `label`, such as a two-line title; it receives the tab, so
     * one snippet can serve every tab.
     */
    content?: import("svelte").Snippet<[ClassicTab]>;
    /** Kit icon name or Iconify data, shown above the label (or before it with `iconStart`). */
    icon?: string | import("@iconify/svelte").IconifyIcon;
    disabled?: boolean;
    /** Makes the tab a link, for tabs that are routes. */
    href?: string;
  };
</script>

<script lang="ts">
  import Icon, { type IconifyIcon } from "@iconify/svelte";
  import { tick } from "svelte";
  import { classicIcon } from "./icons";

  type Props = {
    tabs: readonly ClassicTab[];
    value: string;
    onchange?: (value: string) => void;
    /** Ties tabs to `TabPanel`s: tab `${idPrefix}-tab-${value}`, panel `${idPrefix}-panel-${value}`. */
    idPrefix: string;
    variant?: "standard" | "scrollable" | "fullWidth";
    centered?: boolean;
    color?: "primary" | "secondary" | "inherit";
    /** Draws the 1px divider under the tab list. */
    divider?: boolean;
    iconStart?: boolean;
    ariaLabel?: string;
    scrollLeftLabel?: string;
    scrollRightLabel?: string;
    class?: string;
  };

  let {
    tabs,
    value = $bindable(),
    onchange,
    idPrefix,
    variant = "standard",
    centered = false,
    color = "primary",
    divider = false,
    iconStart = false,
    ariaLabel,
    scrollLeftLabel = "Scroll tabs left",
    scrollRightLabel = "Scroll tabs right",
    class: className = ""
  }: Props = $props();

  let scroller = $state<HTMLElement | null>(null);
  let indicator = $state<{ left: number; width: number } | null>(null);
  let canScrollLeft = $state(false);
  let canScrollRight = $state(false);

  const iconOf = (icon: string | IconifyIcon): string | IconifyIcon =>
    typeof icon === "string" ? classicIcon(icon) : icon;

  const tabElements = (): HTMLElement[] =>
    scroller ? [...scroller.querySelectorAll<HTMLElement>('[role="tab"]')] : [];

  const measure = (): void => {
    if (!scroller) return;
    const selected = scroller.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    indicator = selected ? { left: selected.offsetLeft, width: selected.offsetWidth } : null;
    canScrollLeft = scroller.scrollLeft > 1;
    canScrollRight = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
  };

  const scrollSelectedIntoView = (): void => {
    if (!scroller || variant !== "scrollable") return;
    const selected = scroller.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!selected) return;
    const start = selected.offsetLeft;
    const end = start + selected.offsetWidth;
    if (start < scroller.scrollLeft) scroller.scrollLeft = start;
    else if (end > scroller.scrollLeft + scroller.clientWidth)
      scroller.scrollLeft = end - scroller.clientWidth;
  };

  $effect(() => {
    void value;
    void tabs;
    void tick().then(() => {
      scrollSelectedIntoView();
      measure();
    });
  });

  $effect(() => {
    if (!scroller || typeof ResizeObserver === "undefined") return;
    // Also brings the selected tab into view once the strip has its real width (on mount the
    // strip can still be unlaid-out, or in a background tab).
    const observer = new ResizeObserver(() => {
      scrollSelectedIntoView();
      measure();
    });
    observer.observe(scroller);
    const list = scroller.firstElementChild;
    if (list) observer.observe(list);
    return () => observer.disconnect();
  });

  const select = (next: string): void => {
    if (next === value) return;
    value = next;
    onchange?.(next);
  };

  const onKeydown = (event: KeyboardEvent): void => {
    const elements = tabElements().filter((element) => !element.hasAttribute("disabled"));
    const index = elements.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    const rtl = getComputedStyle(event.currentTarget as HTMLElement).direction === "rtl";
    let next = -1;
    if (event.key === (rtl ? "ArrowLeft" : "ArrowRight")) next = (index + 1) % elements.length;
    else if (event.key === (rtl ? "ArrowRight" : "ArrowLeft"))
      next = (index - 1 + elements.length) % elements.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = elements.length - 1;
    if (next < 0) return;
    event.preventDefault();
    elements[next].focus();
    const tabValue = elements[next].dataset.value;
    if (tabValue !== undefined && !elements[next].hasAttribute("href")) select(tabValue);
  };

  const scrollBy = (direction: -1 | 1): void => {
    scroller?.scrollBy({ left: direction * scroller.clientWidth * 0.8, behavior: "smooth" });
  };
</script>

<div
  class={[
    "cv-tabs",
    variant === "scrollable" && "cv-tabs--scrollable",
    variant === "fullWidth" && "cv-tabs--full-width",
    centered && "cv-tabs--centered",
    color === "secondary" && "cv-tabs--secondary",
    color === "inherit" && "cv-tabs--inherit",
    divider && "cv-tabs--divider",
    className
  ]}
  data-measured={indicator ? "" : undefined}
>
  {#if variant === "scrollable"}
    <button
      type="button"
      class="cv-tabs__scroll-button"
      aria-label={scrollLeftLabel}
      tabindex="-1"
      disabled={!canScrollLeft}
      onclick={() => scrollBy(-1)}
    >
      <Icon icon={classicIcon("mdi:chevron-left")} aria-hidden="true" />
    </button>
  {/if}
  <div class="cv-tabs__scroller" bind:this={scroller} onscroll={measure}>
    <div
      class="cv-tabs__list"
      role="tablist"
      aria-label={ariaLabel}
      tabindex="-1"
      onkeydown={onKeydown}
    >
      {#each tabs as tab (tab.value)}
        {@const selected = tab.value === value}
        {#if tab.href && !tab.disabled}
          <a
            class={[
              "cv-tab",
              tab.icon && !iconStart && "cv-tab--icon-top",
              tab.icon && iconStart && "cv-tab--icon-start"
            ]}
            role="tab"
            id={`${idPrefix}-tab-${tab.value}`}
            href={tab.href}
            data-value={tab.value}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.value}`}
            tabindex={selected ? 0 : -1}
            onclick={() => select(tab.value)}
          >
            {#if tab.icon}<Icon
                icon={iconOf(tab.icon)}
                width="24"
                height="24"
                aria-hidden="true"
              />{/if}
            {#if tab.content}{@render tab.content(tab)}{:else}{tab.label}{/if}
          </a>
        {:else}
          <button
            type="button"
            class={[
              "cv-tab",
              tab.icon && !iconStart && "cv-tab--icon-top",
              tab.icon && iconStart && "cv-tab--icon-start"
            ]}
            role="tab"
            id={`${idPrefix}-tab-${tab.value}`}
            data-value={tab.value}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.value}`}
            tabindex={selected ? 0 : -1}
            disabled={tab.disabled}
            onclick={() => select(tab.value)}
          >
            {#if tab.icon}<Icon
                icon={iconOf(tab.icon)}
                width="24"
                height="24"
                aria-hidden="true"
              />{/if}
            {#if tab.content}{@render tab.content(tab)}{:else}{tab.label}{/if}
          </button>
        {/if}
      {/each}
    </div>
    {#if indicator}
      <span
        class="cv-tabs__indicator"
        style:left={`${indicator.left}px`}
        style:width={`${indicator.width}px`}
        aria-hidden="true"
      ></span>
    {/if}
  </div>
  {#if variant === "scrollable"}
    <button
      type="button"
      class="cv-tabs__scroll-button"
      aria-label={scrollRightLabel}
      tabindex="-1"
      disabled={!canScrollRight}
      onclick={() => scrollBy(1)}
    >
      <Icon icon={classicIcon("mdi:chevron-right")} aria-hidden="true" />
    </button>
  {/if}
</div>
