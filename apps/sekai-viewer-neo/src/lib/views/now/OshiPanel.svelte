<script lang="ts">
  // Now › Your oshi (spec II.1): one oshi at a time (tabs when there are several): their newest
  // card, how many of their cards the visitor owns, the 4★ still missing, the card stories not
  // read yet, whether they give this event's bonus, and their birthday countdown. The oshi and
  // the visitor's cards are local, so the cards load in the browser.
  import { viewHref } from "#lib/prefs/view-url.js";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import AttrIcon from "#lib/components/content/AttrIcon.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { attrName, characterName, characterShortName, rarityName } from "#lib/content-labels.js";
  import Segmented from "#lib/components/Segmented.svelte";
  import { formatMonthDay } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import type { NowData } from "#lib/server/loaders/now.js";
  import LayerLink from "../LayerLink.svelte";
  import { loadCardIndex } from "../me/me-api.svelte.js";
  import { thumbRegion, type MeCard } from "../me/me-data.js";
  import { oshiProgress } from "./oshi-progress.js";

  let { data, eventLive }: { data: NowData; eventLive: boolean } = $props();
  const account = $derived(local.account(data.region));
  const text = useText();

  let picked = $state<number | null>(null);
  const oshi = $derived(
    picked !== null && local.data.oshi.includes(picked) ? picked : (local.data.oshi[0] ?? null)
  );
  const name = $derived(oshi === null ? "" : characterName(text(), oshi));
  const birthday = $derived(data.birthdays.find((item) => item.characterId === oshi) ?? null);
  const isBonus = $derived(oshi !== null && data.bonus.characters.includes(oshi));

  let index = $state<{ region: string; cards: MeCard[] } | null>(null);
  $effect(() => {
    const region = data.region;
    if (local.data.oshi.length === 0) return;
    let live = true;
    loadCardIndex(region).then(
      (cards) => {
        if (live) index = { region, cards };
      },
      () => {}
    );
    return () => {
      live = false;
    };
  });
  const progress = $derived(
    oshi !== null && index?.region === data.region
      ? oshiProgress(index.cards, oshi, account.data.owned, local.data.reading, Date.now())
      : null
  );

  let card = $state<CardListItem | null>(null);
  let loading = $state(false);
  $effect(() => {
    const id = oshi;
    card = null;
    if (id === null) return;
    let live = true;
    loading = true;
    fetch(viewHref(`/api/now/${data.region}/latest-card?character=${id}`))
      .then((response) => (response.ok ? (response.json() as Promise<CardListItem | null>) : null))
      .then(
        (loaded) => {
          if (live) card = loaded;
        },
        () => {}
      )
      .finally(() => {
        if (live) loading = false;
      });
    return () => {
      live = false;
    };
  });
</script>

{#if !local.loaded}
  <div class="h-32 animate-pulse bg-line" aria-hidden="true"></div>
{:else if oshi === null}
  <Section title={text().t("now.oshi.title")}>
    <button
      type="button"
      class="lanes press flex min-h-14 w-full items-center gap-3 border border-dashed border-line2 px-4 py-3 text-left text-sm font-bold text-hi"
      use:hit
      onclick={() => openLayer("oshi")}
    >
      <span
        class="flex size-8 items-center justify-center rounded-full border-2 border-dashed border-line2"
        aria-hidden="true">+</span
      >
      {text().t("now.oshi.pick")}
    </button>
  </Section>
{:else}
  <Section title={text().f("now.oshi.titleNamed", { name })}>
    {#if local.data.oshi.length > 1}
      <Segmented
        label={text().t("now.oshi.title")}
        options={local.data.oshi.map((id) => ({
          value: String(id),
          label: characterName(text(), id),
          shortLabel: characterShortName(text(), id),
          character: id
        }))}
        value={String(oshi)}
        onchange={(value) => (picked = Number(value))}
      />
    {/if}
    <ul class="flex flex-col gap-px border border-line bg-line">
      <li>
        {#if card}
          {@const [before, after] = text()
            .f("now.oshi.latestCard", {
              rarity: rarityName(text(), card.rarity),
              attr: "\u0000"
            })
            .split("\u0000")}
          <LayerLink
            href={`/card/${data.region}/${card.id}`}
            class="flex min-h-16 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
          >
            <CardThumb {card} region={data.region} class="w-12 shrink-0" ring alt={card.prefix} />
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="text-xs text-muted"
                >{before}<AttrIcon
                  attr={card.attr}
                  size={14}
                  decorative
                  class="align-[-3px]"
                />{attrName(text(), card.attr)}{after}</span
              >
              <span class="truncate font-bold">{card.prefix}</span>
            </span>
            <span class="shrink-0 text-sm font-bold text-hi">{text().t("content.preview")} ›</span>
          </LayerLink>
        {:else}
          <div class="flex min-h-16 items-center gap-3 bg-surf px-3 py-2">
            <CharAvatar id={oshi} size={40} />
            <span class="text-sm text-muted">{loading ? "…" : text().t("now.oshi.noCard")}</span>
          </div>
        {/if}
      </li>
      {#if progress}
        <li class="grid grid-cols-2 gap-4 bg-surf px-3 py-2.5">
          {#each [{ labelKey: "now.oshi.cards", have: progress.owned, total: progress.released }, { labelKey: "now.oshi.fourStar", have: progress.fourOwned, total: progress.four }] as row (row.labelKey)}
            <div class="flex flex-col gap-1.5">
              <span class="flex items-baseline justify-between gap-2 text-xs">
                <span class="text-muted">{text().t(row.labelKey)}</span>
                <span class="font-mono font-bold"
                  >{row.have}<span class="font-normal text-muted">/{row.total}</span></span
                >
              </span>
              <span class="relative h-1.5 bg-line" aria-hidden="true">
                <span
                  class="absolute inset-y-0 left-0 bg-hi"
                  style:width="{row.total === 0 ? 0 : (row.have / row.total) * 100}%"
                ></span>
              </span>
            </div>
          {/each}
        </li>
        {#if progress.missingFour.length > 0}
          <li class="flex flex-col gap-2 bg-surf px-3 py-2.5">
            <span class="flex items-baseline justify-between gap-2 text-xs">
              <span class="text-muted">{text().t("now.oshi.missingFour")}</span>
              <a href={`/characters?c=${oshi}&tab=cards`} class="font-bold text-hi hover:underline"
                >{text().f("now.oshi.all", { count: progress.missingFour.length })} ›</a
              >
            </span>
            <ul class="no-scrollbar flex gap-2 overflow-x-auto">
              {#each progress.missingFour.slice(0, 5) as missing (missing.id)}
                {@const wanted = account.isWanted(missing.id)}
                <li class="flex w-14 shrink-0 flex-col gap-1">
                  <LayerLink href={`/card/${data.region}/${missing.id}`} class="block">
                    <CardThumb card={missing} region={thumbRegion} alt={missing.prefix} dim />
                  </LayerLink>
                  <button
                    type="button"
                    aria-pressed={wanted}
                    aria-label={text().f("now.oshi.want", { name: missing.prefix })}
                    class={[
                      "press min-h-7 text-[11px] font-bold",
                      wanted ? "bg-ap text-ap-fg" : "text-muted ring-1 ring-line2 ring-inset"
                    ]}
                    use:hit
                    onclick={() => account.toggleWanted(missing.id)}>{text().t("card.want")}</button
                  >
                </li>
              {/each}
            </ul>
          </li>
        {/if}
        {#if progress.unread > 0}
          <li>
            <a
              href={`/characters?c=${oshi}&tab=story`}
              class="flex min-h-11 items-center justify-between gap-3 bg-surf px-3 py-2 text-sm hover:text-hi"
            >
              <span class="text-muted">{text().t("now.oshi.unread")}</span>
              <span class="font-mono font-bold">{progress.unread} ›</span>
            </a>
          </li>
        {/if}
      {/if}
      {#if eventLive}
        <li class="flex min-h-11 items-center justify-between gap-3 bg-surf px-3 py-2 text-sm">
          <span class="text-muted">{text().t("now.oshi.bonus")}</span>
          <span class={["font-bold", isBonus ? "text-hi" : "text-muted"]}
            >{text().t(isBonus ? "now.oshi.bonusYes" : "now.oshi.bonusNo")}</span
          >
        </li>
      {/if}
      {#if birthday}
        <li class="flex min-h-11 items-center justify-between gap-3 bg-surf px-3 py-2 text-sm">
          <span class="text-muted"
            >{text().f("now.oshi.birthday", {
              date: formatMonthDay(
                Date.UTC(2000, birthday.month - 1, birthday.day, 12),
                text().locale
              )
            })}</span
          >
          <span class={["font-mono font-bold", birthday.daysLeft === 0 && "text-now"]}
            >{birthday.daysLeft === 0
              ? text().t("now.oshi.birthdayToday")
              : text().f("now.oshi.daysLeft", { days: birthday.daysLeft })}</span
          >
        </li>
      {/if}
    </ul>
  </Section>
{/if}
