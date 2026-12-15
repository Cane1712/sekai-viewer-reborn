<!-- MUI Menu: a popup list anchored to an element, with arrow-key navigation between items. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { tick } from "svelte";
  import { placePopup, portal } from "./dom";

  type Props = {
    open: boolean;
    /** The element the menu opens from; focus returns to it on close. */
    anchor: HTMLElement | null;
    onclose?: () => void;
    /** `cover` (MUI default) opens over the anchor; `below` and `below-end` open under it. */
    placement?: "cover" | "below" | "below-end";
    /** Closes the menu after a `[role=menuitem]` is clicked. Default true. */
    closeOnSelect?: boolean;
    id?: string;
    ariaLabel?: string;
    /** Minimum width; `anchor` matches the anchor's width. */
    minWidth?: number | "anchor";
    dense?: boolean;
    class?: string;
    /** Items: `<button class="cv-menu-item" role="menuitem">` or `<a ... role="menuitem">`. */
    children?: Snippet;
  };

  let {
    open = $bindable(false),
    anchor,
    onclose,
    placement = "cover",
    closeOnSelect = true,
    id,
    ariaLabel,
    minWidth,
    dense = false,
    class: className = "",
    children
  }: Props = $props();

  let menu = $state<HTMLElement | null>(null);
  let position = $state({ top: 0, left: 0 });
  let width = $state<number | undefined>(undefined);

  const items = (): HTMLElement[] =>
    menu
      ? [
          ...menu.querySelectorAll<HTMLElement>(
            '[role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"]'
          )
        ].filter(
          (item) => item.getAttribute("aria-disabled") !== "true" && !item.hasAttribute("disabled")
        )
      : [];

  const close = (): void => {
    if (!open) return;
    open = false;
    onclose?.();
    anchor?.focus({ preventScroll: true });
  };

  const reposition = (): void => {
    if (!menu || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    width = minWidth === "anchor" ? rect.width : minWidth;
    position = placePopup(rect, { width: menu.offsetWidth, height: menu.offsetHeight }, placement);
  };

  $effect(() => {
    if (!open || !menu) return;
    reposition();
    void tick().then(() => {
      const selected = menu?.querySelector<HTMLElement>(
        '[aria-checked="true"],[aria-selected="true"]'
      );
      (selected ?? items()[0] ?? menu)?.focus({ preventScroll: true });
    });
    const onResize = () => reposition();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  });

  const move = (delta: number | "first" | "last"): void => {
    const list = items();
    if (list.length === 0) return;
    const current = list.indexOf(document.activeElement as HTMLElement);
    const next =
      delta === "first"
        ? 0
        : delta === "last"
          ? list.length - 1
          : (current + delta + list.length) % list.length;
    list[next].focus();
  };

  const onKeydown = (event: KeyboardEvent): void => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(-1);
        break;
      case "Home":
        event.preventDefault();
        move("first");
        break;
      case "End":
        event.preventDefault();
        move("last");
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close();
        break;
      case "Tab":
        // The menu sits at the end of the document: from the anchor, Tab and Shift+Tab move to
        // the anchor's neighbours.
        close();
        break;
      default:
        if (event.key.length === 1 && /\S/.test(event.key)) {
          const key = event.key.toLocaleLowerCase();
          const match = items().find((item) =>
            item.textContent?.trim().toLocaleLowerCase().startsWith(key)
          );
          match?.focus();
        }
    }
  };

  const onClick = (event: MouseEvent): void => {
    const target = (event.target as HTMLElement).closest(
      '[role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"]'
    );
    if (target && closeOnSelect) close();
  };
</script>

{#if open}
  <div use:portal>
    <!-- An invisible backdrop closes the menu on an outside click, as MUI's Popover does. -->
    <div
      class="cv-backdrop cv-backdrop--invisible"
      style:z-index="var(--cv-z-modal)"
      aria-hidden="true"
      onclick={() => close()}
    ></div>
    <div
      bind:this={menu}
      {id}
      class={["cv-menu", dense && "cv-menu--dense", className]}
      role="menu"
      aria-label={ariaLabel}
      tabindex="-1"
      style:top={`${position.top}px`}
      style:left={`${position.left}px`}
      style:min-width={width === undefined ? undefined : `${width}px`}
      onkeydown={onKeydown}
      onclick={onClick}
    >
      {@render children?.()}
    </div>
  </div>
{/if}
