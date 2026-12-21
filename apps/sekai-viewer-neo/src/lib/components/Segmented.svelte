<script lang="ts" generics="T extends string">
  // A single choice among a few options (WAI-ARIA radio group): Tab enters at the chosen option,
  // arrow keys, Home and End move and choose. The chosen mark slides between options. With
  // `columns`, the options wrap into rows of that many. An option naming a `character` shows
  // their avatar before the label; where a label would not fit, its `shortLabel` (a given name);
  // where neither would, the avatars alone (DESIGN.md › Game content › Characters).

  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import { hit } from "#lib/motion/hit.js";

  type Option = {
    readonly value: T;
    readonly label: string;
    readonly lang?: string;
    readonly character?: number;
    /** What shows where the label does not fit, such as a character's given name. */
    readonly shortLabel?: string;
  };

  let {
    label,
    options,
    value,
    onchange,
    mono = false,
    columns
  }: {
    label: string;
    options: readonly Option[];
    value: T;
    onchange: (value: T) => void;
    mono?: boolean;
    columns?: number;
  } = $props();

  const perRow = $derived(Math.min(columns ?? options.length, options.length));
  const rows = $derived(Math.ceil(options.length / perRow));

  // Character options: the labels show when the widest fits its column (avatar, gap, padding),
  // else the short labels when the widest of those fits, else none.
  const avatarPx = 20;
  const characterOptions = $derived(options.some((option) => option.character !== undefined));
  let room = $state(0);
  const labelWidths: number[] = $state([]);
  const shortWidths: number[] = $state([]);
  const fits = (widths: number[]): boolean => {
    const widest = Math.max(0, ...widths.slice(0, options.length));
    return room > 0 && widest > 0 && widest + avatarPx + 6 + 16 <= room / perRow;
  };
  const shown = $derived<"label" | "short" | null>(
    !characterOptions ? "label" : fits(labelWidths) ? "label" : fits(shortWidths) ? "short" : null
  );
  const named = $derived(shown !== null);
  const labelOf = (option: Option): string =>
    shown === "short" ? (option.shortLabel ?? option.label) : option.label;

  const buttons: HTMLButtonElement[] = $state([]);
  const index = $derived(
    Math.max(
      0,
      options.findIndex((option) => option.value === value)
    )
  );

  const choose = (next: number): void => {
    const count = options.length;
    const target = ((next % count) + count) % count;
    onchange(options[target].value);
    buttons[target]?.focus();
  };

  const onkeydown = (event: KeyboardEvent): void => {
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: options.length - 1
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    choose(moves[event.key]);
  };
</script>

<div
  role="radiogroup"
  aria-label={label}
  tabindex="-1"
  class="relative grid border border-line2"
  style:grid-template-columns={`repeat(${perRow}, minmax(0, 1fr))`}
  {onkeydown}
>
  {#if characterOptions}
    <!-- The group's width and the labels as they would show, to measure them. -->
    <span
      class="pointer-events-none invisible absolute inset-x-0 top-0"
      aria-hidden="true"
      bind:clientWidth={room}
    ></span>
    <span
      class="pointer-events-none invisible absolute inset-0 flex overflow-hidden"
      aria-hidden="true"
    >
      {#each options as option, i (option.value)}
        <span
          class="w-max shrink-0 text-[13px] font-bold whitespace-nowrap"
          bind:clientWidth={labelWidths[i]}>{option.label}</span
        >
        <span
          class="w-max shrink-0 text-[13px] font-bold whitespace-nowrap"
          bind:clientWidth={shortWidths[i]}>{option.shortLabel ?? option.label}</span
        >
      {/each}
    </span>
  {/if}
  <span
    class="chamfer pointer-events-none absolute top-0 left-0 bg-brand transition-transform duration-(--dur-layer) ease-(--m-ease-spring)"
    style:width={`${100 / perRow}%`}
    style:height={`${100 / rows}%`}
    style:transform={`translate(${(index % perRow) * 100}%, ${Math.floor(index / perRow) * 100}%)`}
    aria-hidden="true"
  ></span>
  {#each options as option, i (option.value)}
    <button
      bind:this={buttons[i]}
      type="button"
      role="radio"
      aria-checked={i === index}
      tabindex={i === index ? 0 : -1}
      lang={option.lang}
      class={[
        "chamfer press relative min-h-10 px-1 text-[13px] whitespace-nowrap font-bold transition-colors duration-(--dur-quick)",
        mono && "font-mono",
        i === index ? "text-brand-fg" : "text-fg hover:text-hi"
      ]}
      aria-label={option.character !== undefined && shown !== "label" ? option.label : undefined}
      title={option.character !== undefined && shown !== "label" ? option.label : undefined}
      use:hit
      onclick={() => choose(i)}
      >{#if option.character !== undefined}<span
          class="inline-flex max-w-full items-center justify-center gap-1.5 align-middle"
          ><CharAvatar id={option.character} size={avatarPx} />{#if named}<span class="truncate"
              >{labelOf(option)}</span
            >{/if}</span
        >{:else}{option.label}{/if}</button
    >
  {/each}
</div>
