<script lang="ts">
  // Me › My oshi (spec II.5): avatars on phones; on desktops a band with each oshi's newest card
  // and birthday, and the backup buttons (D4). "+" opens the picker layer over Me; each oshi has
  // a remove button that asks once before taking the character out.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import { daysUntil, regionTimeZones, type MonthDay, type Region } from "@platform/sekai-domain";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import { characterName } from "#lib/content-labels.js";
  import { formatMonthDay } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { exportBackup } from "#lib/local/backup.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import LayerLink from "../LayerLink.svelte";
  import { latestCardOf, type MeCard } from "./me-data.js";

  let {
    region,
    birthdays,
    cards
  }: {
    region: Region;
    birthdays: Readonly<Record<number, MonthDay>>;
    cards: readonly MeCard[] | null;
  } = $props();

  const text = useText();
  const now = Date.now();
  let exported = $state<string | null>(null);
  /** The oshi whose remove button was tapped, waiting for the confirmation. */
  let removing = $state<number | null>(null);

  const confirmRemove = (): void => {
    if (removing !== null && local.isOshi(removing)) local.toggleOshi(removing);
    removing = null;
  };

  const birthdayLabel = (id: number): string | null => {
    const birthday = birthdays[id];
    if (!birthday) return null;
    const date = formatMonthDay(
      Date.UTC(2000, birthday.month - 1, birthday.day),
      text().locale,
      "UTC"
    );
    const days = daysUntil(birthday, now, regionTimeZones[region]);
    return days === 0
      ? text().f("me.oshi.birthdayToday", { date })
      : text().f("me.oshi.birthdayIn", { date, days });
  };

  const onExport = (): void => {
    exported = exportBackup().name;
  };
</script>

<!-- Phones -->
<section class="flex flex-col gap-2 lg:hidden" aria-labelledby="me-oshi">
  <h2 id="me-oshi" class="tick-heading flex min-h-8 items-center truncate text-[15px] font-black">
    {text().t("me.oshi.title")}
  </h2>
  <div class="flex flex-col gap-3 border border-line bg-surf p-3">
    <!-- Padded so the chosen ring (2 px + 2 px offset) is not clipped by the scroller. -->
    <ul class="no-scrollbar -m-1 flex gap-3 overflow-x-auto p-1">
      {#each local.data.oshi as id (id)}
        <li class="relative">
          <a
            href={`/characters?c=${id}`}
            class="press flex w-16 flex-col items-center hover:text-hi"
            use:hit
          >
            <CharacterTag
              {id}
              size={48}
              stack
              selected={removing === id}
              class="w-full text-xs font-bold"
            />
          </a>
          {@render removeButton(id, "right-0.5 top-0 border-line bg-surf text-muted")}
        </li>
      {/each}
      <li>
        <button
          type="button"
          class="press flex w-16 flex-col items-center gap-1 text-muted hover:text-hi"
          aria-label={text().t("me.oshi.pick")}
          use:hit
          onclick={() => openLayer("oshi")}
        >
          <span
            class="flex size-12 items-center justify-center rounded-full border-2 border-dashed border-line2 text-xl"
            aria-hidden="true">+</span
          >
          <span class="text-xs font-bold">{text().t("me.oshi.add")}</span>
        </button>
      </li>
    </ul>
    {@render confirmRow("border-line bg-bg", "bg-brand text-brand-fg")}
  </div>
</section>

<!-- Desktops -->
<section
  class="lanes hidden flex-wrap items-center gap-x-9 gap-y-5 bg-brand px-6 py-5 text-brand-fg lg:flex"
  aria-labelledby="me-oshi-band"
>
  <h2 id="me-oshi-band" class="text-[15px] font-black tracking-[0.2em] [writing-mode:vertical-rl]">
    {text().t("me.oshi.title")}
  </h2>
  {#each local.data.oshi as id (id)}
    {@const latest = cards ? latestCardOf(cards, id, now) : null}
    {@const birthday = birthdayLabel(id)}
    <div class="flex min-w-60 items-center gap-3">
      <span class="relative shrink-0">
        <a href={`/characters?c=${id}`} class="press flex rounded-full" use:hit>
          <CharAvatar {id} size={64} alt={characterName(text(), id)} class="ring-3 ring-brand-fg" />
        </a>
        {@render removeButton(id, "-top-1 -right-1 border-brand-fg bg-brand text-brand-fg")}
      </span>
      <span class="flex min-w-0 flex-col gap-0.5">
        <span class="text-[17px] font-black">{characterName(text(), id)}</span>
        {#if latest}
          <LayerLink
            href={`/card/${region}/${latest.id}`}
            class="max-w-64 truncate text-xs opacity-90 hover:underline"
            >{text().f("me.oshi.latestCard", { name: latest.prefix })}</LayerLink
          >
        {/if}
        {#if birthday}<span class="font-mono text-[11px] opacity-85">{birthday}</span>{/if}
      </span>
    </div>
  {/each}
  <button
    type="button"
    class="press flex items-center gap-2.5 text-left hover:underline"
    use:hit
    onclick={() => openLayer("oshi")}
  >
    <span
      class="flex size-16 items-center justify-center rounded-full border-2 border-dashed border-brand-fg/70 text-2xl"
      aria-hidden="true">+</span
    >
    <span class="text-[13px] font-bold">{text().t("me.oshi.pick")}</span>
  </button>
  {@render confirmRow("basis-full border-brand-fg/40 bg-brand-fg/10", "bg-brand-fg text-brand")}
  <div class="ml-auto flex flex-col items-end gap-2">
    <div class="flex gap-1.5">
      <button
        type="button"
        class="chamfer press min-h-9 bg-brand-fg px-3.5 text-xs font-black text-brand"
        use:hit
        onclick={onExport}>{text().t("me.backup.export")}</button
      >
      <button
        type="button"
        class="chamfer press min-h-9 bg-brand-fg/20 px-3.5 text-xs font-bold"
        use:hit
        onclick={() => openLayer("import")}>{text().t("me.backup.import")}</button
      >
    </div>
    {#if exported}
      <span class="font-mono text-[11px] opacity-90" role="status"
        >{text().f("me.backup.saved", { file: exported })}</span
      >
    {/if}
  </div>
</section>

{#snippet removeButton(id: number, place: string)}
  <button
    type="button"
    class={[
      "press absolute flex size-6 items-center justify-center rounded-full border text-sm leading-none font-black",
      place
    ]}
    aria-label={text().f("me.oshi.remove", { name: characterName(text(), id) })}
    use:hit
    onclick={() => (removing = id)}>×</button
  >
{/snippet}

{#snippet confirmRow(look: string, yes: string)}
  {#if removing !== null}
    <div class={["flex flex-wrap items-center gap-2 border p-2.5", look]} role="alert">
      <span class="min-w-0 flex-1 text-sm font-bold"
        >{text().f("me.oshi.removeConfirm", { name: characterName(text(), removing) })}</span
      >
      <button
        type="button"
        class={["chamfer press min-h-9 px-3.5 text-xs font-black", yes]}
        use:hit
        onclick={confirmRemove}>{text().t("me.oshi.removeYes")}</button
      >
      <button
        type="button"
        class="chamfer press min-h-9 border border-current px-3.5 text-xs font-bold [--chamfer-edge:currentColor]"
        use:hit
        onclick={() => (removing = null)}>{text().t("me.oshi.removeNo")}</button
      >
    </div>
  {/if}
{/snippet}
