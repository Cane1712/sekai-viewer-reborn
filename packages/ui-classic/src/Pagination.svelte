<!-- MUI Pagination: round page buttons with ellipses; buttons, or links when `hrefFor` is set. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { classicIcon } from "./icons";
  import { buildPagination, type PaginationItem } from "./pagination";

  type Labels = {
    navigation: string;
    first: string;
    previous: string;
    next: string;
    last: string;
    /** Accessible name of a page button, e.g. `(page) => \`Go to page ${page}\``. */
    page: (page: number) => string;
  };

  type Props = {
    count: number;
    page: number;
    onchange?: (page: number) => void;
    /** Renders links (for server-paged lists) instead of buttons. */
    hrefFor?: (page: number) => string;
    siblingCount?: number;
    boundaryCount?: number;
    showFirstButton?: boolean;
    showLastButton?: boolean;
    color?: "standard" | "primary" | "secondary";
    variant?: "text" | "outlined";
    size?: "medium" | "small";
    disabled?: boolean;
    labels?: Partial<Labels>;
    class?: string;
  };

  let {
    count,
    page = $bindable(1),
    onchange,
    hrefFor,
    siblingCount = 1,
    boundaryCount = 1,
    showFirstButton = false,
    showLastButton = false,
    color = "standard",
    variant = "text",
    size = "medium",
    disabled = false,
    labels = {},
    class: className = ""
  }: Props = $props();

  const text = $derived<Labels>({
    navigation: "pagination navigation",
    first: "Go to first page",
    previous: "Go to previous page",
    next: "Go to next page",
    last: "Go to last page",
    page: (value: number) => `Go to page ${value}`,
    ...labels
  });

  const items = $derived(
    buildPagination({ count, page, siblingCount, boundaryCount, showFirstButton, showLastButton })
  );

  const icons = {
    first: "mdi:page-first",
    previous: "mdi:chevron-left",
    next: "mdi:chevron-right",
    last: "mdi:page-last"
  } as const;

  const go = (next: number): void => {
    if (next < 1 || next > count || next === page) return;
    page = next;
    onchange?.(next);
  };

  type ControlItem = Exclude<PaginationItem, { type: "start-ellipsis" | "end-ellipsis" }>;

  /** The item as a page or arrow control, or null for an ellipsis. */
  const asControl = (item: PaginationItem): ControlItem | null =>
    item.type === "start-ellipsis" || item.type === "end-ellipsis" ? null : item;

  const labelOf = (item: ControlItem) =>
    item.type === "page" ? text.page(item.page) : text[item.type];
</script>

<nav
  class={[
    "cv-pagination",
    color !== "standard" && `cv-pagination--${color}`,
    variant === "outlined" && "cv-pagination--outlined",
    size === "small" && "cv-pagination--small",
    className
  ]}
  aria-label={text.navigation}
>
  <ul>
    {#each items as entry, index (index)}
      {@const item = asControl(entry)}
      <li>
        {#if !item}
          <span class="cv-pagination-item cv-pagination-item--ellipsis" aria-hidden="true">…</span>
        {:else}
          {@const isDisabled = disabled || (item.type !== "page" && item.disabled)}
          {@const current = item.type === "page" && item.selected}
          {#if hrefFor && !isDisabled}
            <a
              class="cv-pagination-item"
              href={hrefFor(item.page)}
              aria-label={labelOf(item)}
              aria-current={current ? "page" : undefined}
              onclick={() => {
                if (!current) onchange?.(item.page);
              }}
            >
              {#if item.type === "page"}{item.page}{:else}<Icon
                  icon={classicIcon(icons[item.type])}
                  aria-hidden="true"
                />{/if}
            </a>
          {:else}
            <button
              type="button"
              class="cv-pagination-item"
              aria-label={labelOf(item)}
              aria-current={current ? "page" : undefined}
              disabled={isDisabled}
              onclick={() => go(item.page)}
            >
              {#if item.type === "page"}{item.page}{:else}<Icon
                  icon={classicIcon(icons[item.type])}
                  aria-hidden="true"
                />{/if}
            </button>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
</nav>
