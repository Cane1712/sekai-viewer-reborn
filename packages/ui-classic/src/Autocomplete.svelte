<!-- MUI Autocomplete (outlined, single value): a text input that filters a listbox of options,
     with a clear button and a popup indicator. The value is an option's `value` or null. -->
<script lang="ts" module>
  export type ClassicAutocompleteOption = {
    value: string;
    label: string;
    disabled?: boolean;
  };
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import { tick } from "svelte";
  import { classicIcon } from "./icons";
  import { placePopup, portal } from "./dom";

  type Props = {
    value: string | null;
    options: readonly ClassicAutocompleteOption[];
    label: string;
    onchange?: (value: string | null) => void;
    id?: string;
    size?: "medium" | "small";
    fullWidth?: boolean;
    disabled?: boolean;
    /**
     * Hides the floating label and the outline notch; the label stays for screen readers.
     */
    hideLabel?: boolean;
    /**
     * Shown in the empty field; for a field named by a row caption rather than a floating label
     * (pair it with `hideLabel`).
     */
    placeholder?: string;
    /** Most options rendered at once; typing narrows the rest. */
    limit?: number;
    noOptionsText?: string;
    clearLabel?: string;
    openLabel?: string;
    closeLabel?: string;
    class?: string;
  };

  let {
    value = $bindable(),
    options,
    label,
    onchange,
    id,
    size = "medium",
    fullWidth = false,
    disabled = false,
    hideLabel = false,
    placeholder,
    limit = 200,
    noOptionsText = "No options",
    clearLabel = "Clear",
    openLabel = "Open",
    closeLabel = "Close",
    class: className = ""
  }: Props = $props();

  const uid = $props.id();
  const inputId = $derived(id ?? `${uid}-input`);
  const listId = `${uid}-list`;

  let open = $state(false);
  let focused = $state(false);
  let field = $state<HTMLElement | null>(null);
  let input = $state<HTMLInputElement | null>(null);
  let list = $state<HTMLElement | null>(null);
  let position = $state({ top: 0, left: 0, width: 0 });
  let activeIndex = $state(-1);
  // Null while the input shows the selected label; the typed text once the user edits it.
  let query = $state<string | null>(null);

  const selectedOption = $derived(options.find((option) => option.value === value) ?? null);
  const inputText = $derived(query ?? selectedOption?.label ?? "");
  const filtered = $derived.by(() => {
    const needle = (query ?? "").trim().toLocaleLowerCase();
    const matches = needle
      ? options.filter((option) => option.label.toLocaleLowerCase().includes(needle))
      : options;
    return matches.slice(0, Math.max(1, limit));
  });

  const place = async (): Promise<void> => {
    await tick();
    if (!field || !list) return;
    const rect = field.getBoundingClientRect();
    const placed = placePopup(rect, { width: rect.width, height: list.offsetHeight }, "below");
    position = { ...placed, width: rect.width };
  };

  const openList = async (): Promise<void> => {
    if (disabled) return;
    if (!open) {
      open = true;
      const selectedIndex = filtered.findIndex((option) => option.value === value);
      activeIndex = selectedIndex;
    }
    await place();
    list
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  };

  const closeList = (): void => {
    open = false;
    activeIndex = -1;
    query = null;
  };

  const commit = (next: string | null): void => {
    if (next !== value) {
      value = next;
      onchange?.(next);
    }
  };

  const choose = (index: number): void => {
    const option = filtered[index];
    if (!option || option.disabled) return;
    commit(option.value);
    closeList();
    input?.focus({ preventScroll: true });
  };

  const clear = (): void => {
    commit(null);
    query = "";
    input?.focus({ preventScroll: true });
    void openList();
  };

  const moveActive = (delta: number): void => {
    const enabled = filtered.flatMap((option, index) => (option.disabled ? [] : [index]));
    if (enabled.length === 0) return;
    const at = enabled.indexOf(activeIndex);
    const next =
      at < 0
        ? delta > 0
          ? enabled[0]
          : enabled[enabled.length - 1]
        : enabled[(at + delta + enabled.length) % enabled.length];
    activeIndex = next;
    list
      ?.querySelector<HTMLElement>(`[data-index="${next}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  };

  const onKeydown = (event: KeyboardEvent): void => {
    // Keys pressed while an input method composes text (Japanese, Korean, Chinese) belong to it;
    // Safari reports the Enter that ends a composition only through key code 229.
    if (event.isComposing || event.keyCode === 229) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) void openList();
        else moveActive(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        if (!open) void openList();
        else moveActive(-1);
        break;
      case "Enter":
        if (open && activeIndex >= 0) {
          event.preventDefault();
          choose(activeIndex);
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          closeList();
        } else if (value !== null) {
          event.preventDefault();
          commit(null);
        }
        break;
      case "Tab":
        closeList();
        break;
    }
  };

  const onInput = (event: Event): void => {
    query = (event.currentTarget as HTMLInputElement).value;
    activeIndex = -1;
    void openList();
  };

  $effect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (target && (field?.contains(target) || list?.contains(target))) return;
      closeList();
    };
    const onViewportChange = (): void => void place();
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  });

  // Keep the popup under the field while the filtered list changes height.
  $effect(() => {
    void filtered.length;
    if (open) void place();
  });
</script>

<div
  class={["cv-text-field", "cv-autocomplete", fullWidth && "cv-text-field--full-width", className]}
>
  <div
    bind:this={field}
    class={[
      "cv-input",
      "cv-input--adorned-end",
      (inputText !== "" || focused) && "cv-input--shrink",
      size === "small" && "cv-input--small",
      fullWidth && "cv-input--full-width",
      disabled && "cv-input--disabled",
      hideLabel && "cv-input--hidden-label"
    ]}
    data-open={open ? "" : undefined}
  >
    <input
      bind:this={input}
      id={inputId}
      class="cv-input__input"
      type="text"
      role="combobox"
      autocomplete="off"
      spellcheck="false"
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls={listId}
      aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
      placeholder={placeholder || " "}
      value={inputText}
      {disabled}
      oninput={onInput}
      onkeydown={onKeydown}
      onfocus={() => (focused = true)}
      onblur={() => (focused = false)}
      onclick={() => void openList()}
    />
    <label class="cv-input-label" for={inputId}>{label}</label>
    <span class="cv-input-adornment cv-input-adornment--end cv-autocomplete__actions">
      {#if value !== null && !disabled}
        <button
          type="button"
          class="cv-icon-button cv-icon-button--small cv-autocomplete__clear"
          aria-label={clearLabel}
          title={clearLabel}
          tabindex="-1"
          onclick={clear}
        >
          <Icon icon={classicIcon("mdi:close")} aria-hidden="true" />
        </button>
      {/if}
      <button
        type="button"
        class="cv-icon-button cv-icon-button--small cv-autocomplete__popup-indicator"
        aria-label={open ? closeLabel : openLabel}
        title={open ? closeLabel : openLabel}
        tabindex="-1"
        {disabled}
        data-open={open ? "" : undefined}
        onclick={() => {
          if (open) closeList();
          else {
            input?.focus({ preventScroll: true });
            void openList();
          }
        }}
      >
        <Icon icon={classicIcon("mdi:menu-down")} aria-hidden="true" />
      </button>
    </span>
    <fieldset class="cv-input__outline" aria-hidden="true">
      <legend
        >{#if !hideLabel}<span>{label}</span>{/if}</legend
      >
    </fieldset>
  </div>
</div>

{#if open}
  <div use:portal>
    <ul
      bind:this={list}
      id={listId}
      class="cv-menu cv-autocomplete__listbox"
      role="listbox"
      aria-label={label}
      style:top={`${position.top}px`}
      style:left={`${position.left}px`}
      style:width={`${position.width}px`}
    >
      {#each filtered as option, index (option.value)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li
          id={`${listId}-${index}`}
          class={["cv-menu-item", index === activeIndex && "cv-menu-item--active"]}
          role="option"
          data-index={index}
          aria-selected={option.value === value}
          aria-disabled={option.disabled || undefined}
          onpointerdown={(event) => event.preventDefault()}
          onclick={() => choose(index)}
          onmousemove={() => {
            if (!option.disabled) activeIndex = index;
          }}
        >
          {option.label}
        </li>
      {:else}
        <li class="cv-autocomplete__no-options" role="presentation">{noOptionsText}</li>
      {/each}
    </ul>
  </div>
{/if}
