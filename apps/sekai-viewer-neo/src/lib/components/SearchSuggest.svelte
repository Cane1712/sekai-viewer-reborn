<script lang="ts">
  // Names to finish the word being typed in a search field: the characters and units it can
  // begin, in any language. Choosing one writes the name in the reader's language. ↓ from the
  // field moves into the list, ↑ from the top and Esc go back.
  import type { UnitCode } from "@platform/sekai-domain";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import { characterName, unitName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { interpretSearch, nameMatches } from "#lib/search/search-terms.js";

  let {
    value,
    open,
    input,
    onpick
  }: {
    value: string;
    open: boolean;
    input: HTMLInputElement | undefined;
    onpick: (value: string) => void;
  } = $props();
  const text = useText();
  let list = $state<HTMLUListElement>();

  type Option = { key: string; label: string; character?: number; unit?: UnitCode };
  const word = $derived(/(\S+)$/.exec(value)?.[1] ?? "");
  const options = $derived.by<Option[]>(() => {
    if (!word || word.startsWith('"')) return [];
    const { characters, units } = nameMatches(word);
    const items: Option[] = [
      ...characters.map((id) => ({
        key: `c${id}`,
        label: characterName(text(), id),
        character: id
      })),
      ...units.map((unit) => ({ key: unit, label: unitName(text(), unit), unit }))
    ];
    // A word that already names exactly what would be offered needs no list.
    const meaning = interpretSearch(word);
    const named = meaning.characters.length + meaning.units.length;
    return named > 0 && named === items.length ? [] : items;
  });
  const shown = $derived(open && options.length > 0);

  const pick = (option: Option): void => {
    onpick(`${value.slice(0, value.length - word.length)}${option.label} `);
    input?.focus();
  };

  const buttons = (): HTMLButtonElement[] => [...(list?.querySelectorAll("button") ?? [])];
  $effect(() => {
    if (!input) return;
    const field = input;
    const down = (event: KeyboardEvent): void => {
      if (event.key === "ArrowDown" && shown) {
        event.preventDefault();
        buttons()[0]?.focus();
      }
    };
    field.addEventListener("keydown", down);
    return () => field.removeEventListener("keydown", down);
  });
  const move = (event: KeyboardEvent, index: number): void => {
    const all = buttons();
    if (event.key === "ArrowDown") all[Math.min(index + 1, all.length - 1)]?.focus();
    else if (event.key === "ArrowUp") (index === 0 ? input : all[index - 1])?.focus();
    else if (event.key === "Escape") input?.focus();
    else return;
    event.preventDefault();
  };
</script>

{#if shown}
  <ul
    bind:this={list}
    class="absolute inset-x-0 top-full z-30 mt-1 flex flex-col border-2 border-line2 bg-surf py-1"
    aria-label={text().t("search.suggestions")}
  >
    {#each options as option, index (option.key)}
      <li>
        <button
          type="button"
          class="flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm font-bold hover:bg-bg hover:text-hi focus-visible:bg-bg focus-visible:text-hi focus-visible:outline-none"
          onmousedown={(event) => event.preventDefault()}
          onclick={() => pick(option)}
          onkeydown={(event) => move(event, index)}
        >
          {#if option.character}
            <CharAvatar id={option.character} size={28} />
          {:else if option.unit}
            <UnitIcon unit={option.unit} size={28} decorative />
          {/if}
          <span class="truncate">{option.label}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}
