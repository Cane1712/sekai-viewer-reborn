<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onMount } from "svelte";
  import { checkIcon } from "./icons";
  import type { LanguagePickerOption, LanguagePickerProps } from "./language-picker.types";

  // A combobox: focus stays in the search field, which owns the keyboard and
  // points at the highlighted option with aria-activedescendant.
  let {
    options,
    currentLocale,
    labels,
    filterLocales,
    suggestLocales,
    disabled = false,
    autofocus = false,
    onselect
  }: LanguagePickerProps = $props();

  const MAX_SUGGESTIONS = 3;
  const id = $props.id();
  const listboxId = `${id}-listbox`;
  const hintId = `${id}-hint`;

  let query = $state("");
  let activeIndex = $state(-1);
  // Browser languages are only known on the client; SSR shows the current locale alone.
  let preferredTags = $state<readonly string[]>([]);
  let searchInput: HTMLInputElement | null = $state(null);

  const searching = $derived(query.trim() !== "");
  const optionByCode = $derived(new Map(options.map((option) => [option.code, option])));
  const suggestedOptions = $derived.by<LanguagePickerOption[]>(() => {
    if (searching) return [];
    const suggestions: LanguagePickerOption[] = [];
    for (const code of suggestLocales?.(preferredTags) ?? []) {
      const option = optionByCode.get(code);
      if (option && code !== currentLocale && !suggestions.includes(option)) {
        suggestions.push(option);
      }
    }
    const current = optionByCode.get(currentLocale);
    return [...(current ? [current] : []), ...suggestions.slice(0, MAX_SUGGESTIONS)];
  });
  // Only a search lists languages beyond the suggestions.
  const matchedOptions = $derived.by<readonly LanguagePickerOption[]>(() => {
    if (!searching) return [];
    // Keep the filter's own order: it ranks exact code and region matches first.
    const matches: LanguagePickerOption[] = [];
    for (const code of new Set(filterLocales(query.trim()))) {
      const option = optionByCode.get(code);
      if (option) matches.push(option);
    }
    return matches;
  });
  // Every option in keyboard order; the suggestions and the matches are never shown together.
  const visibleOptions = $derived([
    ...suggestedOptions.map((option) => ({ option, id: `${id}-suggested-${option.code}` })),
    ...matchedOptions.map((option) => ({ option, id: `${id}-match-${option.code}` }))
  ]);
  const activeId = $derived(visibleOptions[activeIndex]?.id);

  const select = (code: string): void => {
    if (!disabled) onselect(code);
  };

  const handleInput = (event: Event & { currentTarget: HTMLInputElement }): void => {
    // A query highlights its first match so Enter picks it.
    activeIndex = event.currentTarget.value.trim() ? 0 : -1;
  };

  const handleKeydown = (event: KeyboardEvent): void => {
    // keyCode 229 marks IME keystrokes in Safari, which reports isComposing late.
    if (event.isComposing || event.keyCode === 229) return;
    const lastIndex = visibleOptions.length - 1;
    if (event.key === "Escape") {
      if (query === "") return;
      // The first Escape only clears the search; the host's popover or dialog stays open.
      event.preventDefault();
      event.stopPropagation();
      query = "";
      activeIndex = -1;
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      activeIndex = Math.min(activeIndex + 1, lastIndex);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      activeIndex = activeIndex === -1 ? lastIndex : Math.max(activeIndex - 1, 0);
    } else if (event.key === "Enter") {
      const active = visibleOptions[activeIndex];
      if (active) {
        event.preventDefault();
        select(active.option.code);
      }
    }
  };

  $effect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  });

  onMount(() => {
    preferredTags = navigator.languages?.length
      ? [...navigator.languages]
      : [navigator.language].filter(Boolean);
    if (autofocus) searchInput?.focus({ preventScroll: true });
  });
</script>

{#snippet optionRow(option: LanguagePickerOption, optionId: string, index: number)}
  {@const selected = option.code === currentLocale}
  <div
    id={optionId}
    role="option"
    tabindex="-1"
    aria-selected={selected}
    aria-disabled={disabled || undefined}
    data-locale={option.code}
    class={`flex min-h-11 cursor-pointer items-center gap-2 rounded-field px-2 py-1 text-sm aria-disabled:cursor-not-allowed aria-disabled:opacity-60 [@media(hover:hover)]:hover:bg-base-content/8 ${selected ? "font-semibold" : ""} ${index === activeIndex ? "bg-base-content/10 outline-2 -outline-offset-2 outline-(--archive-focus-ring)" : ""}`}
    onmousedown={(event) => {
      // Keep focus, and with it the keyboard, in the search field.
      event.preventDefault();
    }}
    onclick={() => select(option.code)}
    onkeydown={(event) => {
      // Reached only when assistive technology focuses the option itself.
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select(option.code);
      }
    }}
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
{/snippet}

<div class="flex flex-col gap-2">
  <input
    bind:this={searchInput}
    bind:value={query}
    type="search"
    role="combobox"
    class="input min-h-11 w-full bg-(--archive-surface-default)"
    aria-label={labels.search}
    placeholder={labels.searchPlaceholder}
    aria-controls={listboxId}
    aria-expanded="true"
    aria-autocomplete="list"
    aria-activedescendant={activeId}
    aria-describedby={searching ? undefined : hintId}
    autocomplete="off"
    spellcheck="false"
    oninput={handleInput}
    onkeydown={handleKeydown}
  />

  <div
    id={listboxId}
    role="listbox"
    aria-label={labels.list}
    class="@container flex flex-col gap-2"
  >
    {#if suggestedOptions.length > 0}
      <div
        role="group"
        aria-label={labels.suggested}
        class="grid grid-cols-1 gap-x-1 @md:grid-cols-2 @xl:grid-cols-3"
      >
        <div class="col-span-full px-2 pb-1 text-xs font-semibold opacity-70" aria-hidden="true">
          {labels.suggested}
        </div>
        {#each suggestedOptions as option, index (option.code)}
          {@render optionRow(option, `${id}-suggested-${option.code}`, index)}
        {/each}
      </div>
    {/if}
    {#if matchedOptions.length > 0}
      <div class="grid grid-cols-1 gap-x-1 @md:grid-cols-2 @xl:grid-cols-3">
        {#each matchedOptions as option, index (option.code)}
          {@render optionRow(option, `${id}-match-${option.code}`, index)}
        {/each}
      </div>
    {/if}
  </div>

  {#if !searching}
    <p id={hintId} class="px-2 pb-1 text-xs text-(--archive-text-muted)">{labels.searchHint}</p>
  {/if}

  <div role="status">
    {#if searching && matchedOptions.length === 0}
      <p class="px-2 py-3 text-sm text-(--archive-text-muted)">{labels.noMatch}</p>
    {/if}
  </div>
</div>
