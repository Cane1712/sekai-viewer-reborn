<script lang="ts">
  // The model viewer's motion or expression picker on phones: a sheet over the lower half of the
  // view, the stage still in sight above it. A tap plays an item at once and leaves the sheet
  // open to try another. It behaves as the layer sheets do (src/lib/layers/LayerFrame.svelte):
  // a dialog that takes the focus and gives it back, pulled down (header, or the list at its
  // top) to close, rising from the bottom unless motion is reduced.
  import closeIcon from "@iconify-icons/mdi/close";
  import magnify from "@iconify-icons/mdi/magnify";
  import type { Attachment } from "svelte/attachments";
  import Icon from "#lib/components/Icon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { dragOffsetFor, pullsSheet, shouldDismiss } from "#lib/layers/drag.js";
  import { layerIn, layerOut } from "#lib/motion/layer-transition.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { pickerGroups, type ModelGroup } from "./model-labels.js";

  let {
    title,
    filterLabel,
    groups,
    set,
    current,
    loading,
    note,
    ready,
    setName,
    onset,
    onplay,
    onclose
  }: {
    title: string;
    filterLabel: string;
    groups: readonly ModelGroup[];
    /** The set shown (its key); the first without one. */
    set: string | undefined;
    current: string | null;
    /** The item whose file is downloading. */
    loading: string | null;
    /** Why the last choice did not play, while it is reported. */
    note: string | null;
    /** The model is in, so an empty list has nothing (not yet anything). */
    ready: boolean;
    setName: (key: string) => string;
    onset: (key: string) => void;
    onplay: (name: string) => void;
    onclose: () => void;
  } = $props();

  const text = useText();
  const titleId = $props.id();
  let query = $state("");
  const shown = $derived(pickerGroups(groups, set, query));
  let sheet = $state<HTMLElement>();

  // ---- pull down to close: the header, or the list once it is scrolled to the top ----

  let drag = $state<{ startY: number; lastY: number; lastT: number; velocity: number } | null>(
    null
  );
  let offset = $state(0);
  const begin = (y: number, time: number): void => {
    drag = { startY: y, lastY: y, lastT: time, velocity: 0 };
  };
  const follow = (y: number, time: number): void => {
    if (drag === null) return;
    const dt = Math.max(1, time - drag.lastT);
    drag.velocity = (y - drag.lastY) / dt;
    drag.lastY = y;
    drag.lastT = time;
    offset = dragOffsetFor(y - drag.startY);
  };
  const release = (): void => {
    if (drag === null) return;
    // A finger held still before letting go is not a flick.
    const velocity = performance.now() - drag.lastT > 100 ? 0 : drag.velocity;
    const dismiss = shouldDismiss(offset, velocity);
    drag = null;
    if (dismiss) onclose();
    else offset = 0;
  };
  const onpointerdown = (event: PointerEvent): void => {
    if (event.button !== 0 || (event.target as Element).closest("button")) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    begin(event.clientY, event.timeStamp);
  };

  const pullList: Attachment<HTMLElement> = (list) => {
    // "idle" until the first move decides; "scroll" hands over to "pull" once the list is back
    // at its top while the finger still moves down; "off": a sideways touch or a second finger.
    let gesture: "idle" | "scroll" | "pull" | "off" = "off";
    let x0 = 0;
    let lastY = 0;
    const start = (event: TouchEvent): void => {
      gesture = event.touches.length === 1 ? "idle" : "off";
      x0 = event.touches[0].clientX;
      lastY = event.touches[0].clientY;
    };
    const move = (event: TouchEvent): void => {
      const touch = event.touches[0];
      const dy = touch.clientY - lastY;
      if (gesture === "idle") {
        const dx = touch.clientX - x0;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        if (Math.abs(dx) > Math.abs(dy)) gesture = "off";
        else if (event.cancelable && pullsSheet(list.scrollTop <= 0, dx, dy)) {
          gesture = "pull";
          begin(lastY, event.timeStamp);
        } else gesture = "scroll";
      } else if (gesture === "scroll" && dy > 0 && list.scrollTop <= 0) {
        gesture = "pull";
        begin(touch.clientY, event.timeStamp);
      }
      lastY = touch.clientY;
      if (gesture !== "pull") return;
      if (event.cancelable) event.preventDefault();
      follow(touch.clientY, event.timeStamp);
    };
    const end = (): void => {
      if (gesture === "pull") release();
      gesture = "off";
    };
    list.addEventListener("touchstart", start, { passive: true });
    list.addEventListener("touchmove", move, { passive: false });
    list.addEventListener("touchend", end);
    list.addEventListener("touchcancel", end);
    return () => {
      list.removeEventListener("touchstart", start);
      list.removeEventListener("touchmove", move);
      list.removeEventListener("touchend", end);
      list.removeEventListener("touchcancel", end);
    };
  };

  // ---- a dialog: focus in on open, back to the opener on close, Tab kept inside ----

  const takeFocus: Attachment<HTMLElement> = (node) => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    node.focus({ preventScroll: true });
    return () => {
      // After the view under the sheet is no longer inert.
      requestAnimationFrame(() => {
        if (opener?.isConnected && !opener.closest("[inert]"))
          opener.focus({ preventScroll: true });
      });
    };
  };
  const onkeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Tab" || !sheet) return;
    const items = [...sheet.querySelectorAll<HTMLElement>("button, input")].filter(
      (item) => !item.hasAttribute("disabled") && item.getClientRects().length > 0
    );
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === sheet)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  /** The chosen set's chip in view when the sheet opens. */
  const showChosen: Attachment<HTMLElement> = (row) => {
    const chip = row.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (chip) row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
  };

  const motion = $derived({
    presentation: "sheet" as const,
    desktop: false,
    reduced: prefs.reducedMotion || !prefs.fx.layers,
    scale: prefs.scale,
    dragOffset: () => offset
  });
  const headingClass = "font-mono text-[11px] tracking-[.1em] text-muted";
</script>

<!-- The scrim is clear: the model stays in full view above the sheet. -->
<button
  type="button"
  class="absolute inset-0 z-10 cursor-default @4xl:hidden"
  tabindex="-1"
  aria-label={text().t("layer.close")}
  onclick={onclose}
></button>
<div
  bind:this={sheet}
  {@attach takeFocus}
  class={[
    "absolute inset-x-0 bottom-0 z-10 flex h-[55%] flex-col border-t border-line bg-surf pb-[env(safe-area-inset-bottom)] outline-none @4xl:hidden",
    !drag && "transition-transform duration-(--dur-layer) ease-(--m-ease-out)"
  ]}
  style:transform={offset !== 0 ? `translateY(${offset}px)` : undefined}
  role="dialog"
  aria-modal="true"
  aria-labelledby={titleId}
  tabindex="-1"
  {onkeydown}
  in:layerIn|global={motion}
  out:layerOut|global={motion}
>
  <span class="draw-line absolute inset-x-0 top-0 z-1 h-0.75 origin-left bg-hi" aria-hidden="true"
  ></span>
  <!-- Dragging the header down is a touch shortcut for the close button beside it. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="relative flex shrink-0 cursor-grab touch-none items-center pt-1 pl-4 select-none active:cursor-grabbing"
    {onpointerdown}
    onpointermove={(event) => follow(event.clientY, event.timeStamp)}
    onpointerup={release}
    onpointercancel={release}
  >
    <span class="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 bg-line2" aria-hidden="true"
    ></span>
    <h3 id={titleId} class="min-w-0 flex-1 truncate text-sm font-black">{title}</h3>
    <button
      type="button"
      class="press flex size-11 shrink-0 items-center justify-center hover:text-hi"
      aria-label={text().t("layer.close")}
      onclick={onclose}><Icon icon={closeIcon} /></button
    >
  </div>
  <div class="flex shrink-0 flex-col gap-2 px-3 pb-2">
    <label class="relative flex items-center">
      <Icon icon={magnify} size={16} class="pointer-events-none absolute left-2.5 text-muted" />
      <input
        type="search"
        bind:value={query}
        class="min-h-10 w-full border border-line2 bg-bg pr-2 pl-8 text-sm"
        placeholder={filterLabel}
        aria-label={filterLabel}
      />
    </label>
    {#if groups.length > 1}
      <div
        {@attach showChosen}
        class="no-scrollbar relative -mx-3 flex gap-1.5 overflow-x-auto px-3"
        role="group"
        aria-label={text().t("model.group")}
      >
        {#each groups as group (group.key)}
          <Chip
            pressed={query.trim() === "" && group.key === shown[0]?.key}
            onclick={() => {
              query = "";
              onset(group.key);
            }}>{setName(group.key)}</Chip
          >
        {/each}
      </div>
    {/if}
    {#if note}<p class="text-xs font-bold text-hi">{note}</p>{/if}
  </div>
  <div
    {@attach pullList}
    class="grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-1.5 overflow-y-auto overscroll-contain px-3 pb-3"
  >
    {#each shown as group (group.key)}
      {#if shown.length > 1}
        <p class={[headingClass, "col-span-3 pt-1.5"]}>{setName(group.key)}</p>
      {/if}
      {#each group.items as item (item.name)}
        {@const chosen = current === item.name}
        <button
          type="button"
          class={[
            "chamfer press relative flex min-h-11 items-center justify-center overflow-hidden px-1.5 py-1 text-center text-xs/tight font-bold wrap-break-word",
            chosen ? "bg-brand text-brand-fg" : "bg-bg hover:text-hi"
          ]}
          aria-pressed={chosen}
          aria-busy={loading === item.name}
          onclick={() => onplay(item.name)}
          >{item.label}{#if loading === item.name}<span
              class="nav-progress absolute inset-x-0 bottom-0 h-0.75 [--brand:var(--brand-fg)]"
              aria-hidden="true"
            ></span>{/if}</button
        >
      {/each}
    {:else}
      <p class="col-span-3 text-xs text-muted">
        {text().t(ready || query ? "model.none" : "model.loading")}
      </p>
    {/each}
  </div>
</div>
