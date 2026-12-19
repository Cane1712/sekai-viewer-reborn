<script lang="ts">
  // Theme color (DESIGN.md › Color › Theme color): the 26 characters by unit, then a color of
  // the visitor's own. One radio group: Tab enters at the chosen swatch; arrow keys, Home and
  // End move and choose.
  import checkIcon from "@iconify-icons/mdi/check";
  import Icon from "./Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { contrast, normalizeHex } from "#lib/theme/color.js";
  import {
    characterColor,
    characterIds,
    unitCharacters,
    type CharacterId,
    type ThemeChoice
  } from "#lib/theme/palette.js";

  const text = useText();
  const t = (key: string): string => text().t(key);

  const choice = $derived(prefs.current.theme);
  // The last color of the visitor's own, kept while a character is chosen.
  let customHex = $state(
    prefs.current.theme.kind === "custom" ? prefs.current.theme.hex : "#ff7aa8"
  );
  // What the hex field shows; typing edits it, and it follows the color otherwise.
  let hexDraft = $derived(customHex.slice(1));
  $effect(() => {
    if (choice.kind === "custom") customHex = choice.hex;
  });

  // Every radio in order: the characters, then "custom".
  const order: readonly (CharacterId | "custom")[] = [...characterIds, "custom"];
  const current = $derived(choice.kind === "character" ? choice.id : "custom");
  const radios: Record<string, HTMLButtonElement | undefined> = $state({});

  const choose = (item: CharacterId | "custom", focus = false): void => {
    const next: ThemeChoice =
      item === "custom" ? { kind: "custom", hex: customHex } : { kind: "character", id: item };
    prefs.set("theme", next);
    if (focus) radios[String(item)]?.focus();
  };

  const onkeydown = (event: KeyboardEvent): void => {
    const index = order.indexOf(current);
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: order.length - 1
    };
    if (!(event.key in moves) || (event.target as HTMLElement).tagName === "INPUT") return;
    event.preventDefault();
    const count = order.length;
    choose(order[(((moves[event.key] ?? 0) % count) + count) % count], true);
  };

  const ink = (hex: string): string => (contrast(hex, "#ffffff") >= 3 ? "#ffffff" : "#0f2724");

  const setCustom = (value: string): void => {
    const hex = normalizeHex(value);
    if (!hex) return;
    customHex = hex;
    prefs.set("theme", { kind: "custom", hex });
  };

  const chosenName = $derived(
    choice.kind === "character" ? t(`character.${choice.id}`) : t("settings.theme.custom")
  );
</script>

{#snippet swatch(item: CharacterId | "custom", color: string, name: string)}
  {@const selected = current === item}
  <button
    bind:this={radios[String(item)]}
    type="button"
    role="radio"
    aria-checked={selected}
    aria-label={name}
    title={name}
    tabindex={selected ? 0 : -1}
    class={[
      "chamfer press relative flex size-10 items-center justify-center transition-transform duration-(--dur-quick)",
      selected && "scale-110"
    ]}
    style:background={item === "custom" && !selected && choice.kind !== "custom"
      ? `conic-gradient(from 200deg, #ff5c8a, #ffcc33, #4fd1a5, #4f8cff, #b36bff, #ff5c8a)`
      : color}
    use:hit
    onclick={() => choose(item)}
  >
    {#if selected}
      <span
        class="flex size-6 items-center justify-center border-2"
        style:border-color={ink(color)}
        style:color={ink(color)}
      >
        <Icon icon={checkIcon} class="size-4" />
      </span>
    {/if}
  </button>
{/snippet}

<div class="flex flex-col gap-3">
  <span class="text-sm font-bold">
    {t("settings.theme")} · <span class="text-hi">{chosenName}</span>
  </span>
  <div
    role="radiogroup"
    aria-label={t("settings.theme")}
    tabindex="-1"
    class="flex flex-col gap-2.5"
    {onkeydown}
  >
    {#each unitCharacters as group (group.unit)}
      <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
        <span class="text-xs font-bold text-muted sm:w-36 sm:shrink-0"
          >{t(`unit.${group.unit}`)}</span
        >
        <div class="flex flex-wrap gap-2">
          {#each group.ids as id (id)}
            {@render swatch(id, characterColor(id), t(`character.${id}`))}
          {/each}
        </div>
      </div>
    {/each}
    <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
      <span class="text-xs font-bold text-muted sm:w-36 sm:shrink-0"
        >{t("settings.theme.custom")}</span
      >
      <div class="flex flex-wrap items-center gap-2">
        {@render swatch("custom", customHex, t("settings.theme.custom"))}
        <label class="flex min-h-10 items-center gap-2 border border-line2 bg-surf px-2">
          <span class="sr-only">{t("settings.theme.customColor")}</span>
          <input
            type="color"
            class="size-7 cursor-pointer border-0 bg-transparent p-0"
            value={customHex}
            oninput={(event) => setCustom(event.currentTarget.value)}
          />
        </label>
        <label
          class="flex min-h-10 items-center border border-line2 bg-surf pr-2 font-mono text-sm"
        >
          <span class="px-2 text-muted" aria-hidden="true">#</span>
          <span class="sr-only">{t("settings.theme.hex")}</span>
          <input
            class="w-[7ch] bg-transparent uppercase outline-none"
            maxlength="7"
            spellcheck="false"
            autocomplete="off"
            bind:value={hexDraft}
            onchange={() => setCustom(hexDraft)}
            onkeydown={(event) => {
              if (event.key === "Enter") setCustom(hexDraft);
            }}
          />
        </label>
      </div>
    </div>
  </div>
</div>
