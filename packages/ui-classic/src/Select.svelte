<!-- MUI Select: a combobox button with a floating label and a listbox menu. -->
<script lang="ts" module>
  export type ClassicSelectOption = {
    value: string;
    /** Text of the option; also its accessible name and the typeahead key. */
    label: string;
    disabled?: boolean;
    /** Kit icon name or Iconify data shown before the text (MUI ListItemIcon style). */
    icon?: string | import("@iconify/svelte").IconifyIcon;
    /** Images shown before the text, such as rarity stars or an attribute icon. */
    images?: readonly { src: string; alt?: string; width?: number; height?: number }[];
    /** Shows only the icon or images; the text stays for screen readers. */
    hideLabel?: boolean;
  };
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { Snippet } from "svelte";
  import { tick } from "svelte";
  import { classicIcon } from "./icons";
  import { placePopup, portal } from "./dom";

  type Props = {
    value: string;
    options: readonly ClassicSelectOption[];
    label: string;
    onchange?: (value: string) => void;
    /** Form field name; a hidden input carries the value for plain form posts. */
    name?: string;
    id?: string;
    size?: "medium" | "small";
    variant?: "outlined" | "standard";
    /**
     * Outlined only: cut a notch in the border for the shrunk label (default); `false` leaves the
     * label sitting on the border.
     */
    notched?: boolean;
    fullWidth?: boolean;
    disabled?: boolean;
    error?: boolean;
    helperText?: string;
    /** Shown when `value` matches no option. */
    placeholder?: string;
    /**
     * Renders an option, in the menu and as the selected value, in place of its icon, images
     * and text (MUI MenuItem children). `where` is "menu" or "value".
     */
    optionContent?: Snippet<[ClassicSelectOption, "menu" | "value"]>;
    class?: string;
  };

  let {
    value = $bindable(),
    options,
    label,
    onchange,
    name,
    id,
    size = "medium",
    variant = "outlined",
    notched = true,
    fullWidth = false,
    disabled = false,
    error = false,
    helperText,
    placeholder = "",
    optionContent,
    class: className = ""
  }: Props = $props();

  const uid = $props.id();
  const buttonId = $derived(id ?? `${uid}-select`);
  const labelId = `${uid}-label`;
  const listId = `${uid}-list`;
  const helperId = `${uid}-helper`;

  let open = $state(false);
  let field = $state<HTMLElement | null>(null);
  let button = $state<HTMLButtonElement | null>(null);
  let list = $state<HTMLElement | null>(null);
  let position = $state({ top: 0, left: 0, width: 0 });
  let activeIndex = $state(-1);

  const selectedOption = $derived(options.find((option) => option.value === value));
  const enabledIndexes = $derived(
    options.flatMap((option, index) => (option.disabled ? [] : [index]))
  );

  const openList = async (): Promise<void> => {
    if (disabled) return;
    open = true;
    const selectedIndex = options.findIndex((option) => option.value === value);
    activeIndex = selectedIndex >= 0 ? selectedIndex : (enabledIndexes[0] ?? -1);
    await tick();
    if (!field || !list) return;
    const rect = field.getBoundingClientRect();
    const placed = placePopup(rect, { width: rect.width, height: list.offsetHeight }, "below");
    position = { ...placed, width: rect.width };
    list.focus({ preventScroll: true });
    list
      .querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  const closeList = (): void => {
    open = false;
    button?.focus({ preventScroll: true });
  };

  const choose = (index: number): void => {
    const option = options[index];
    if (!option || option.disabled) return;
    if (option.value !== value) {
      value = option.value;
      onchange?.(option.value);
    }
    closeList();
  };

  const moveActive = (delta: number): void => {
    if (enabledIndexes.length === 0) return;
    const position = enabledIndexes.indexOf(activeIndex);
    const next =
      position < 0
        ? enabledIndexes[0]
        : enabledIndexes[Math.min(enabledIndexes.length - 1, Math.max(0, position + delta))];
    activeIndex = next;
    list
      ?.querySelector<HTMLElement>(`[data-index="${next}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  const onButtonKeydown = (event: KeyboardEvent): void => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      void openList();
    }
  };

  const onListKeydown = (event: KeyboardEvent): void => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive(-1);
        break;
      case "Home":
        event.preventDefault();
        activeIndex = enabledIndexes[0] ?? -1;
        break;
      case "End":
        event.preventDefault();
        activeIndex = enabledIndexes[enabledIndexes.length - 1] ?? -1;
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(activeIndex);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        closeList();
        break;
      case "Tab":
        // The list sits at the end of the document: from the button, Tab and Shift+Tab move to
        // the button's neighbours.
        closeList();
        break;
      default:
        if (event.key.length === 1 && /\S/.test(event.key)) {
          const key = event.key.toLocaleLowerCase();
          const match = options.findIndex(
            (option) => !option.disabled && option.label.toLocaleLowerCase().startsWith(key)
          );
          if (match >= 0) activeIndex = match;
        }
    }
  };
</script>

{#snippet content(option: ClassicSelectOption, where: "menu" | "value")}
  {#if optionContent}{@render optionContent(
      option,
      where
    )}{:else if option.icon || option.images?.length}<span class="cv-select__option"
      >{#if option.icon}<Icon
          icon={typeof option.icon === "string" ? classicIcon(option.icon) : option.icon}
          class="cv-select__option-icon"
          aria-hidden="true"
        />{/if}{#each option.images ?? [] as image, imageIndex (imageIndex)}<img
          class="cv-select__option-image"
          src={image.src}
          alt=""
          width={image.width}
          height={image.height}
        />{/each}<span class={option.hideLabel ? "cv-visually-hidden" : undefined}
        >{option.label}</span
      ></span
    >{:else}{option.label}{/if}
{/snippet}

<div class={["cv-form-control", fullWidth && "cv-form-control--full-width", className]}>
  <div
    bind:this={field}
    class={[
      "cv-input",
      "cv-select",
      (selectedOption || placeholder) && "cv-input--shrink",
      size === "small" && "cv-input--small",
      variant === "standard" && "cv-input--standard",
      fullWidth && "cv-input--full-width",
      error && "cv-input--error",
      disabled && "cv-input--disabled"
    ]}
    data-open={open ? "" : undefined}
  >
    <span class="cv-input-label" id={labelId}>{label}</span>
    <button
      bind:this={button}
      type="button"
      id={buttonId}
      class="cv-input__input"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={listId}
      aria-labelledby={`${labelId} ${buttonId}`}
      aria-describedby={helperText ? helperId : undefined}
      aria-invalid={error || undefined}
      {disabled}
      onclick={() => (open ? closeList() : void openList())}
      onkeydown={onButtonKeydown}
    >
      {#if selectedOption}{@render content(selectedOption, "value")}{:else if placeholder}<span
          class="cv-text-disabled">{placeholder}</span
        >{:else}&#8203;{/if}
    </button>
    <Icon icon={classicIcon("mdi:menu-down")} class="cv-select__icon" aria-hidden="true" />
    <fieldset class="cv-input__outline" aria-hidden="true">
      <legend
        >{#if notched}<span>{label}</span>{/if}</legend
      >
    </fieldset>
    {#if name}<input type="hidden" {name} {value} />{/if}
  </div>
  {#if helperText}
    <p class={["cv-helper-text", error && "cv-helper-text--error"]} id={helperId}>{helperText}</p>
  {/if}
</div>

{#if open}
  <div use:portal>
    <div
      class="cv-backdrop cv-backdrop--invisible"
      style:z-index="var(--cv-z-modal)"
      aria-hidden="true"
      onclick={() => closeList()}
    ></div>
    <ul
      bind:this={list}
      id={listId}
      class="cv-menu"
      role="listbox"
      tabindex="-1"
      aria-labelledby={labelId}
      aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
      style:top={`${position.top}px`}
      style:left={`${position.left}px`}
      style:min-width={`${position.width}px`}
      onkeydown={onListKeydown}
    >
      {#each options as option, index (option.value)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li
          id={`${listId}-${index}`}
          class={["cv-menu-item", index === activeIndex && "cv-menu-item--active"]}
          role="option"
          data-index={index}
          aria-selected={option.value === value}
          aria-disabled={option.disabled || undefined}
          onclick={() => choose(index)}
          onmousemove={() => {
            if (!option.disabled) activeIndex = index;
          }}
        >
          {@render content(option, "menu")}
        </li>
      {/each}
    </ul>
  </div>
{/if}
