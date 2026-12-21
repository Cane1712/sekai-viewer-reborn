<script lang="ts">
  // A card (DESIGN.md › Layers; spec III.1): its art, stats, skill, stories and what it relates to.
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { isUnreleased } from "#lib/spoilers.js";
  import {
    canTrain,
    cardGallery,
    trainedOnly,
    characterColor,
    formatSkillDescription,
    unitOfCharacter
  } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import AttrIcon from "#lib/components/content/AttrIcon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import StatTile from "#lib/components/content/StatTile.svelte";
  import {
    attrName,
    characterName,
    rarityName,
    skillIcon,
    skillName,
    unitName
  } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { CardDetailData, CardGacha } from "#lib/server/loaders/cards.js";
  import { untrack } from "svelte";
  import LayerLink from "../LayerLink.svelte";
  import ContentRow from "../library/ContentRow.svelte";
  import GallerySection from "../gallery/GallerySection.svelte";
  import CardStats from "./CardStats.svelte";
  import MyCard from "./MyCard.svelte";
  import EventRowView from "../library/EventRowView.svelte";
  import { MoreList } from "../library/more-list.svelte.js";
  import ShowMore from "../library/ShowMore.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { liveTypeKey } from "../live/live-labels.js";
  import { page } from "$app/state";
  import { composedLandscapeUrl } from "#lib/composed-image.js";
  import { openOwnCard, openShare } from "#lib/layers/controller.js";
  import { useView, withParam } from "../view-context.js";

  let { data }: { data: CardDetailData } = $props();
  const text = useText();
  const view = useView();

  const card = $derived(data.card);
  const region = $derived(data.region);
  const account = $derived(local.account(region));

  // Every other gacha the card can be pulled from, 10 at a time (cards.ts › fetchCardGachaPage).
  const noGachas = { items: [], total: 0, hasNext: false, page: 1 };
  const otherGachas = new MoreList<CardGacha>(
    untrack(() => data.otherGachas ?? noGachas),
    () => ""
  );
  $effect.pre(() => {
    const skip = data.gachas.map((gacha) => gacha.id).join(",");
    const base = `/api/card/${data.region}/${data.card.id}/gachas`;
    otherGachas.reset(data.otherGachas ?? noGachas, (page) => `${base}?page=${page}&skip=${skip}`);
  });
  // A card that comes trained has only its trained art: no choice to offer.
  const onlyTrained = $derived(trainedOnly(card));
  const trainable = $derived(canTrain(card.rarity) && !onlyTrained);
  const trained = $derived(
    onlyTrained || (trainable && view.url().searchParams.get("art") === "trained")
  );
  // The landscape card composed on the server (`/img`): the share sheet's picture and the page's
  // link preview, with the art shown here.
  const picture = $derived(composedLandscapeUrl(card, region, trained));
  const share = (): void =>
    openShare({
      title: card.prefix,
      url: new URL(view.url().pathname + view.url().search, window.location.origin).href,
      image: picture
    });
  const unit = $derived(card.character?.unit ?? unitOfCharacter(card.characterId ?? 0));
  const name = $derived(characterName(text(), card.characterId));
  const color = $derived(characterColor(card.characterId));
  const phrase = $derived(
    card.gachaPhrase && card.gachaPhrase.trim() !== "-" ? card.gachaPhrase.trim() : null
  );
  // Links among the card's actions look like its chips (Chip, not pressed).
  const action =
    "chamfer press inline-flex min-h-9 shrink-0 items-center gap-1.5 bg-surf px-3 text-sm font-bold whitespace-nowrap text-fg ring-1 ring-line2 ring-inset hover:text-hi";
  // The skill's description at any of its levels: the visitor's copy's level for an owned card,
  // otherwise the top one, until another is picked.
  const skillTop = $derived(card.skill?.maxLevel ?? 1);
  const ownSkillLevel = $derived(account.cardDetail(card.id)?.skillLevel ?? skillTop);
  // Another card starts unpicked again.
  let pickedSkillLevel = $derived.by<number | null>(() => (void card.id, null));
  const skillLevel = $derived(Math.min(skillTop, pickedSkillLevel ?? ownSkillLevel));
  const description = $derived(
    card.skill ? formatSkillDescription({ skill: card.skill, skillLevel }) : null
  );
  // JP first, then the card's region: a card released only outside Japan has its art there.
  const artSources = $derived(
    [...new Set(["jp", region] as const)]
      .map((server) => assets.cardFull(card.assetBundleName, trained, server))
      .filter((url) => url !== null)
  );
  let artAttempt = $state(0);
  $effect(() => {
    void artSources;
    artAttempt = 0;
  });
  const art = $derived(artSources[artAttempt] ?? null);
  const artFailed = $derived(artAttempt >= artSources.length);

  $effect(() => {
    local.viewed({
      kind: "card",
      href: `/card/${region}/${card.id}`,
      title: card.prefix
    });
  });

  const storyKinds = ["first_part", "second_part"] as const;
  const gallery = $derived(cardGallery(assets, card, region));
</script>

<svelte:head>
  {#if view.mode === "page"}
    <title>{text().f("page.title", { page: card.prefix })}</title>
    <meta property="og:title" content={card.prefix} />
    {#if picture}
      <meta property="og:image" content={new URL(picture, page.url.origin).href} />
      <meta name="twitter:card" content="summary_large_image" />
    {/if}
  {/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <Hero {color} class="-mx-4 -mt-4 border-x-0 border-t-0 lg:-mx-5 lg:-mt-5">
    <div class="relative aspect-video w-full">
      {#if art && !artFailed}
        <img
          src={art}
          alt={text().t("card.artLabel")}
          class="absolute inset-0 size-full object-cover"
          onerror={() => (artAttempt += 1)}
        />
      {:else}
        <div class="absolute inset-0 flex items-center justify-center">
          <CardThumb {card} {trained} {region} class="w-28" />
        </div>
      {/if}
    </div>
  </Hero>

  <header class="flex items-start gap-3">
    <CardThumb
      {card}
      {trained}
      {region}
      class="w-16 shrink-0"
      ring={local.isOshi(card.characterId ?? 0)}
    />
    <div class="flex min-w-0 flex-col gap-0.5">
      <p class="truncate text-xs text-muted">
        {name} ·
        {#if unit}<UnitIcon {unit} size={14} decorative class="align-[-3px]" />{/if}
        {unitName(text(), unit)} ·
        <AttrIcon attr={card.attr} size={14} decorative class="align-[-3px]" />
        {attrName(text(), card.attr)} · {rarityName(text(), card.rarity)}
      </p>
      {#if isUnreleased(card)}<NotOut class="self-start" />{/if}
      <h2 class="text-xl/tight font-black">{card.prefix}</h2>
      {#if phrase}
        <!-- What the card says when it is pulled, in the server's language. -->
        <blockquote class="mt-1 border-l-2 pl-2 text-sm text-soft" style:border-color={color}>
          {phrase}
        </blockquote>
      {/if}
    </div>
  </header>

  {#if trainable}
    <Segmented
      label={text().t("card.artLabel")}
      options={[
        { value: "untrained", label: text().t("card.untrained") },
        { value: "trained", label: text().t("card.trained") }
      ]}
      value={trained ? "trained" : "untrained"}
      onchange={(value) =>
        view.setUrl(withParam(view.url(), "art", value === "trained" ? "trained" : null))}
    />
  {/if}

  <!-- Power and debut are as wide as their figures; the skill takes the rest and wraps. -->
  <div class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2">
    <StatTile
      label={text().t("card.power")}
      value={formatNumber(data.max?.total, text().locale)}
      icon={assets.totalPower()}
    />
    <StatTile
      label={text().t("card.skill")}
      value={skillName(text(), card.skill?.kind)}
      icon={skillIcon(card.skill?.kind)}
      mono={false}
    />
    <StatTile label={text().t("card.debut")} value={formatDate(card.releaseAt, text().locale)} />
  </div>

  <CardStats
    {card}
    {region}
    powers={data.powers}
    episodes={data.episodes}
    trainingBonus={data.trainingBonus}
    masterRankBonuses={data.masterRankBonuses}
  />

  {#if card.skill}
    <Section title={card.skill.name ?? text().t("card.skill")}>
      {#snippet action()}
        {#if skillTop > 1}
          <div class="w-56 max-w-full shrink-0">
            <Segmented
              label={text().t("card.skillLevel")}
              mono
              options={Array.from({ length: skillTop }, (_, index) => ({
                value: String(index + 1),
                label: text().f("card.levelShort", { level: index + 1 })
              }))}
              value={String(skillLevel)}
              onchange={(value) => (pickedSkillLevel = Number(value))}
            />
          </div>
        {/if}
      {/snippet}
      <p class="text-sm whitespace-pre-line">{description ?? "—"}</p>
    </Section>
  {/if}

  <Section title={text().t("card.watch")}>
    <div class="flex flex-wrap gap-2">
      {#each storyKinds as part (part)}
        {@const episode = data.episodes.find((item) => item.part === part)}
        {#if episode}
          <LayerLink href={`/story/${region}/card/${episode.id}`} class={action}
            >▶ {text().t(`card.story.${part}`)}</LayerLink
          >
        {/if}
      {/each}
    </div>
  </Section>

  {#snippet gachaRow(gacha: CardGacha)}
    <li>
      <ContentRow
        href={`/gacha/${region}/${gacha.id}`}
        title={gacha.name}
        value={formatDate(gacha.startAt, text().locale)}
      >
        {#snippet thumb()}
          <Thumb src={assets.gachaBanner(gacha.id, region)} class="aspect-2/1 w-24" />
        {/snippet}
      </ContentRow>
    </li>
  {/snippet}

  <!-- What the card leads to: its event, the gachas that pick it up and the others it is in, the
       event's virtual live. -->
  {#if data.events.length > 0}
    <Section title={text().f("card.events", { count: data.events.length })}>
      <ul class="flex flex-col gap-px border border-line bg-line">
        {#each data.events as event (event.id)}
          <li><EventRowView {event} {region} /></li>
        {/each}
      </ul>
    </Section>
  {/if}

  {#if data.gachas.length > 0}
    <Section title={text().f("card.gachas", { count: data.gachas.length })}>
      <ul class="flex flex-col gap-px border border-line bg-line">
        {#each data.gachas as gacha (gacha.id)}
          {@render gachaRow(gacha)}
        {/each}
      </ul>
    </Section>
  {/if}

  {#if otherGachas.total > 0}
    <Section title={text().f("card.otherGachas", { count: otherGachas.total })}>
      {#if otherGachas.items.length > 0}
        <ul class="flex flex-col gap-px border border-line bg-line">
          {#each otherGachas.items as gacha (gacha.id)}
            {@render gachaRow(gacha)}
          {/each}
        </ul>
      {/if}
      <ShowMore list={otherGachas} />
    </Section>
  {/if}

  {#if data.virtualLives.length > 0}
    <Section title={text().f("card.lives", { count: data.virtualLives.length })}>
      <ul class="flex flex-col gap-px border border-line bg-line">
        {#each data.virtualLives as live (live.id)}
          <li>
            <ContentRow
              href={`/live/${region}/${live.id}`}
              title={live.name}
              meta={text().t(liveTypeKey(live.type))}
              value={formatDate(live.startAt, text().locale)}
            >
              {#snippet thumb()}
                <Thumb
                  src={assets.virtualLiveBanner(live.assetBundleName, region)}
                  class="aspect-2/1 w-24"
                />
              {/snippet}
            </ContentRow>
          </li>
        {/each}
      </ul>
    </Section>
  {/if}

  {#if card.flavorText && card.flavorText !== "-"}
    <Section title={text().t("card.flavor")}>
      <p class="text-sm whitespace-pre-line text-soft">{card.flavorText}</p>
    </Section>
  {/if}

  <GallerySection title={card.prefix} images={gallery} />

  {#if account.isOwned(card.id)}
    <MyCard
      {card}
      {region}
      powers={data.powers}
      episodes={data.episodes}
      trainingBonus={data.trainingBonus}
      masterRankBonuses={data.masterRankBonuses}
      maxTotal={data.max?.total ?? null}
    />
  {/if}

  <div class="flex flex-wrap gap-2">
    <!-- Toggles: the filled state says it is on; the words stay the same. -->
    <!-- Owned adds at once (its Owned section appears to edit); on an owned card it asks first. -->
    <Chip
      pressed={account.isOwned(card.id)}
      onclick={() =>
        account.isOwned(card.id) ? openOwnCard(region, card.id) : account.toggleOwned(card.id)}
    >
      {text().t("card.owned")}
    </Chip>
    <Chip pressed={local.inCompare(card.id)} onclick={() => local.toggleCompare(card.id)}>
      {text().t("card.compare")}
    </Chip>
    <Chip pressed={local.isFavoriteCard(card.id)} onclick={() => local.toggleFavoriteCard(card.id)}>
      {text().t("card.favorite")}
    </Chip>
    <Chip pressed={account.isWanted(card.id)} onclick={() => account.toggleWanted(card.id)}>
      {text().t("card.want")}
    </Chip>
    <button type="button" class={action} onclick={share}>{text().t("card.share")}</button>
    {#if card.characterId}
      <a href={`/characters?c=${card.characterId}&tab=cards`} class={action}
        >{text().f("card.characterCards", { name })} <span aria-hidden="true">›</span></a
      >
    {/if}
  </div>
</article>
