<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onMount } from "svelte";
  import { checkIcon } from "./icons";
  import type { LanguagePickerProps } from "./language-picker.types";

  // A listbox of every language. The options take focus themselves: Tab reaches
  // the current language, and the arrow, Home, and End keys move between them.
  let {
    options,
    currentLocale,
    labels,
    disabled = false,
    autofocus = false,
    onselect
  }: LanguagePickerProps = $props();

  let listbox: HTMLElement | null = $state(null);
  let focusedIndex = $state(-1);

  // The option Tab reaches: the focused one, else the current language.
  const tabStopIndex = $derived(
    focusedIndex >= 0
      ? focusedIndex
      : Math.max(
          options.findIndex((option) => option.code === currentLocale),
          0
        )
  );

  const select = (code: string): void => {
    if (!disabled) onselect(code);
  };

  const focusOption = (index: number): void => {
    listbox?.querySelectorAll<HTMLElement>('[role="option"]')[index]?.focus();
  };

  const handleKeydown = (event: KeyboardEvent, index: number, code: string): void => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(code);
      return;
    }
    const lastIndex = options.length - 1;
    const targets: Partial<Record<string, number>> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: lastIndex
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    focusOption(Math.min(Math.max(target, 0), lastIndex));
  };

  onMount(() => {
    if (autofocus) focusOption(tabStopIndex);
  });
</script>

<div bind:this={listbox} role="listbox" aria-label={labels.list} class="flex flex-col">
  {#each options as option, index (option.code)}
    {@const selected = option.code === currentLocale}
    <div
      role="option"
      tabindex={index === tabStopIndex ? 0 : -1}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-locale={option.code}
      class={`flex min-h-11 cursor-pointer items-center gap-2 rounded-field px-2 py-1 text-sm outline-(--archive-focus-ring) focus-visible:bg-base-content/10 focus-visible:outline-2 focus-visible:-outline-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 [@media(hover:hover)]:hover:bg-base-content/8 ${selected ? "font-semibold" : ""}`}
      onclick={() => select(option.code)}
      onkeydown={(event) => handleKeydown(event, index, option.code)}
      onfocus={() => (focusedIndex = index)}
      onblur={() => (focusedIndex = -1)}
    >
      <Icon
        icon={checkIcon}
        class={`size-4 shrink-0 ${selected ? "text-primary" : "invisible"}`}
        aria-hidden="true"
      />
      <span class="min-w-0 flex-1 wrap-break-word text-start"
        ><bdi lang={option.code}>{option.name}</bdi></span
      >
      <span class="shrink-0 whitespace-nowrap text-xs text-(--archive-text-muted)" dir="ltr"
        >{option.code}</span
      >
    </div>
  {/each}
</div>
