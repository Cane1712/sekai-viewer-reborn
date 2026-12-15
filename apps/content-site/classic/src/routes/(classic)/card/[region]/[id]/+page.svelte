<script lang="ts">
  import "#classic/icons/routes/card.js";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import {
    Dialog,
    TabPanel,
    Tabs,
    type ClassicTab,
    type ClassicViewerImage
  } from "@platform/ui-classic";
  import {
    getCardCutoutAssetURL,
    getCardCutoutTrimmedAssetURL,
    getCardFullAssetURL,
    getCardGachaAssetURL,
    getCardGachaVoiceAssetURL,
    getCardSmallAssetURL,
    getCardThumbnailAssetURL
  } from "#lib/assets/index.js";
  import type {
    CardDetail,
    CardDetailEpisode,
    CardDetailParams,
    CardGachaBanner,
    CardRelatedEvent
  } from "#lib/domain/card-detail.js";
  import type { MissionCharacterOption } from "#lib/domain/mission.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { cardStoryLive2dHref, cardStoryTextHref } from "#classic/card-links.js";
  import { describeSkill, maxSkillLevel } from "#classic/card-skill.js";
  import {
    cardStarCount,
    cardStarURL,
    isBirthdayCard,
    isTrainableCard,
    isTrainedOnlyCard
  } from "#classic/card-type.js";
  import CardThumb from "#classic/components/card/CardThumb.svelte";
  import RegionElsewhere from "#classic/components/card/RegionElsewhere.svelte";
  import AudioPlayButton from "#classic/components/classic/AudioPlayButton.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import ClassicSlider from "#classic/components/classic/ClassicSlider.svelte";
  import CommentSection from "#classic/components/classic/CommentSection.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DateTimeText from "#classic/components/classic/DateTimeText.svelte";
  import DetailImageTabs, {
    type DetailImageTab
  } from "#classic/components/classic/DetailImageTabs.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import FilterChip from "#classic/components/classic/FilterChip.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import LinkNoDecoration from "#classic/components/classic/LinkNoDecoration.svelte";
  import MaterialIcon from "#classic/components/classic/MaterialIcon.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import ResourceBox from "#classic/components/classic/ResourceBox.svelte";
  import {
    attributeIconURL,
    characterIconURL,
    unitLogoURL
  } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { characterNameText, pageContentTransText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  type CardDetailExtras = NonNullable<Awaited<PageData["extras"]>>;

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  const region = $derived(data.region as SupportedRegion);

  type CardPayload = Awaited<PageData["cardPayload"]>;
  type UnitNames = Awaited<PageData["unitProfiles"]>;

  // Reborn's load resolves the card and the unit names before a document is sent when they
  // arrive in time, so the server render shows the card; otherwise they stream like the rest.
  let streamedPayload = $state<CardPayload | null>(null);
  let payloadFailed = $state(false);
  const payload = $derived(
    data.cardPayload instanceof Promise ? streamedPayload : (data.cardPayload as CardPayload)
  );
  const card = $derived<CardDetail | null>(payload?.card ?? null);
  // Raw card JSON, served in development builds only.
  const debugJson = $derived(payload?.debugCardJson ?? null);
  const status = $derived.by((): "loading" | "ready" | "missing" | "error" => {
    if (payloadFailed) return "error";
    if (!payload) return "loading";
    return payload.card ? "ready" : payload.error ? "error" : "missing";
  });
  let streamedUnitNames = $state<UnitNames>({});
  const unitNames = $derived(
    data.unitProfiles instanceof Promise ? streamedUnitNames : (data.unitProfiles as UnitNames)
  );

  let params = $state<CardDetailParams | null>(null);
  let episodes = $state<CardDetailEpisode[]>([]);
  let events = $state<CardRelatedEvent[]>([]);
  let gachas = $state<CardGachaBanner[]>([]);
  let regions = $state<SupportedRegion[]>([]);
  let characters = $state<MissionCharacterOption[]>([]);
  let extras = $state<CardDetailExtras | null>(null);
  let debugOpen = $state(false);

  $effect(() => {
    let active = true;
    function settle<T>(value: Promise<T> | T, apply: (resolved: T) => void): void {
      void Promise.resolve(value).then(
        (resolved) => {
          if (active) apply(resolved);
        },
        () => {}
      );
    }
    extras = null;
    streamedPayload = null;
    payloadFailed = false;
    if (data.cardPayload instanceof Promise) {
      void data.cardPayload.then(
        (resolved) => {
          if (active) streamedPayload = resolved;
        },
        () => {
          if (active) payloadFailed = true;
        }
      );
    }
    settle(data.params, (value) => (params = value));
    settle(data.episodes, (value) => (episodes = value));
    settle(data.relatedEvents, (value) => (events = value));
    settle(data.gachas, (value) => (gachas = value));
    settle(data.availableRegions, (value) => (regions = value));
    if (data.unitProfiles instanceof Promise) {
      settle(data.unitProfiles, (value) => (streamedUnitNames = value ?? {}));
    }
    settle(data.characters, (value) => (characters = value ?? []));
    settle(data.extras, (value) => (extras = value));
    return () => {
      active = false;
    };
  });

  const birthday = $derived(card ? isBirthdayCard(card) : false);
  const trainable = $derived(card ? isTrainableCard(card) : false);
  const trainedOnly = $derived(card ? isTrainedOnlyCard(card) : false);
  const hasTrainedArt = $derived(trainable && !birthday);
  const characterId = $derived(card?.character?.id ?? null);
  const characterName = $derived.by(() => {
    if (!card) return "";
    const listed = characters.find((chara) => chara.id === characterId)?.name;
    if (listed) return listed;
    return [card.character?.firstName, card.character?.givenName].filter(Boolean).join(" ");
  });
  const unitName = (unit: string): string => unitNames[unit] ?? formatUnitFallbackLabel(unit);
  const characterUnit = $derived(card?.character?.unit ?? null);
  const characterLabel = $derived(characterNameText(characterId, characterName));

  const prefixLabel = $derived(
    card ? pageContentTransText(`card_prefix:${card.id}`, card.title) : ""
  );
  const heading = $derived(
    card ? `${prefixLabel} - ${characterLabel}` : `${t("shared.nav.card")} ${data.cardId}`
  );
  const documentTitle = $derived(
    card
      ? createPageTitle(prefixLabel, characterLabel, t("shared.nav.card"))
      : createPageTitle(heading)
  );
  // The regions that have a card this region lacks, for the missing-card message.
  const otherRegions = $derived(regions.filter((other) => other !== region));

  // Trimmed art tabs appear only when the image exists.
  let trimmed = $state<{ normal: boolean; trained: boolean }>({ normal: false, trained: false });
  $effect(() => {
    const name = card?.assetBundleName;
    if (!name) return;
    let active = true;
    trimmed = { normal: false, trained: false };
    const probe = (src: string, key: "normal" | "trained"): void => {
      const image = new Image();
      image.onload = () => {
        if (active) trimmed = { ...trimmed, [key]: true };
      };
      image.src = src;
    };
    const probeInBrowser = (): void => {
      if (!trainedOnly) probe(getCardCutoutTrimmedAssetURL(name, false), "normal");
      if (trainable) probe(getCardCutoutTrimmedAssetURL(name, true), "trained");
    };
    // The server checks with HEAD requests; the browser downloads the images only when it
    // could not tell.
    void Promise.resolve(data.trimmedArt).then(
      (known) => {
        if (!active) return;
        if (known) trimmed = known;
        else probeInBrowser();
      },
      () => {
        if (active) probeInBrowser();
      }
    );
    return () => {
      active = false;
    };
  });
  const artTabs = $derived.by((): DetailImageTab[] => {
    const name = card?.assetBundleName;
    if (!card || !name) return [];
    const art = (trained: boolean, value: string, label: string): DetailImageTab => ({
      value,
      label,
      src: getCardFullAssetURL(name, trained),
      alt: `${card?.title ?? ""} ${label}`,
      downloadHref: getCardFullAssetURL(name, trained, "jp", "png")
    });
    const trim = (trained: boolean, value: string, label: string): DetailImageTab => ({
      value,
      label,
      src: getCardCutoutTrimmedAssetURL(name, trained),
      alt: `${card?.title ?? ""} ${label}`,
      contain: true,
      downloadHref: getCardCutoutTrimmedAssetURL(name, trained, "jp", "png")
    });
    const tabs: DetailImageTab[] = [];
    if (!trainedOnly) tabs.push(art(false, "0", t("card.tab.normal")));
    if (!trainedOnly && trimmed.normal) tabs.push(trim(false, "2", t("card.tab.normalTrim")));
    if (trainable) tabs.push(art(true, "1", t("card.tab.trained")));
    if (trainable && trimmed.trained) tabs.push(trim(true, "3", t("card.tab.trainedTrim")));
    return tabs;
  });
  let artTab = $state("");

  // The gallery holds the art kinds the tabs do not show, each only when the image exists.
  const loadGallery = async (): Promise<ClassicViewerImage[]> => {
    const name = card?.assetBundleName;
    if (!card || !name) return [];
    const title = card.title;
    const states = trainedOnly
      ? [{ trained: true, label: t("card.trained") }]
      : trainable
        ? [
            { trained: false, label: t("card.normal") },
            { trained: true, label: t("card.trained") }
          ]
        : [{ trained: false, label: t("card.normal") }];
    const kinds: { key: string; url: (trained: boolean, ext?: string) => string }[] = [
      { key: "thumbnail", url: (trained) => getCardThumbnailAssetURL(name, trained) },
      { key: "small", url: (trained) => getCardSmallAssetURL(name, trained) },
      { key: "cutout", url: (trained, ext) => getCardCutoutAssetURL(name, trained, "jp", ext) },
      { key: "gacha", url: (trained, ext) => getCardGachaAssetURL(name, trained, "jp", ext) }
    ];
    const candidates: ClassicViewerImage[] = kinds.flatMap((kind) =>
      states.map((state): ClassicViewerImage => {
        const label = `${t(`cardGallery.asset.${kind.key}`)} (${state.label})`;
        return {
          src: kind.url(state.trained),
          alt: `${title} ${label}`,
          caption: label,
          downloadHref:
            kind.key === "cutout" || kind.key === "gacha"
              ? kind.url(state.trained, "png")
              : kind.url(state.trained)
        };
      })
    );
    // The server knows which images exist; the browser asks only when it could not tell.
    const known = await Promise.resolve(data.galleryArt).catch(() => null);
    if (known) {
      const present = new Set(known);
      const keys = kinds.flatMap((kind) =>
        states.map((state) => `${kind.key}:${state.trained ? 1 : 0}`)
      );
      return candidates.filter((_, index) => present.has(keys[index]!));
    }
    const found = await Promise.all(
      candidates.map(async (image): Promise<ClassicViewerImage | null> => {
        try {
          return (await fetch(image.src, { method: "HEAD" })).ok ? image : null;
        } catch {
          return null;
        }
      })
    );
    return found.filter((image): image is ClassicViewerImage => image !== null);
  };

  // The page opens with every level at its maximum.
  const maxNormalLevel = $derived(card?.maxLevel ?? 1);
  const maxCardLevel = $derived(
    hasTrainedArt ? (card?.trainingMaxLevel ?? maxNormalLevel) : maxNormalLevel
  );
  const skillLevelMax = $derived(card?.skill ? maxSkillLevel(card.skill) : 1);
  const masterRankMax = $derived(
    extras?.masterLessons.length
      ? extras.masterLessons[extras.masterLessons.length - 1].masterRank
      : 0
  );
  // Each slider is writable and returns to its maximum when the card's data changes.
  let cardLevel = $derived(maxCardLevel);
  let skillLevel = $derived(skillLevelMax);
  let characterRank = $derived(extras?.maxCharacterRank ?? 1);
  let unitCount = $state(2);
  let masterRank = $derived(masterRankMax);
  let sideStory1 = $state(true);
  let sideStory2 = $state(true);

  const skillText = (skill: CardDetail["skill"]) =>
    skill
      ? describeSkill({
          skill,
          skillLevel,
          characterRank,
          unitCount,
          characterName: characterLabel
        })
      : null;
  const normalSkill = $derived(skillText(card?.skill ?? null));
  const trainedSkill = $derived(skillText(extras?.trainedSkill ?? null));
  const usesCharacterRank = $derived(
    !!normalSkill?.usesCharacterRank || !!trainedSkill?.usesCharacterRank
  );
  const usesUnitCount = $derived(!!normalSkill?.usesUnitCount || !!trainedSkill?.usesUnitCount);

  const stats = $derived.by(() => {
    const at = params?.parameters.find((entry) => entry.level === cardLevel);
    const base = [at?.performance ?? 0, at?.technique ?? 0, at?.stamina ?? 0];
    const training = params?.specialTrainingBonus;
    const trainedBonus =
      cardLevel > maxNormalLevel && training
        ? [training.performance, training.technique, training.stamina]
        : [0, 0, 0];
    const episodeBonus = [0, 0, 0];
    [sideStory1, sideStory2].forEach((unlocked, index) => {
      const episode = episodes[index];
      if (!unlocked || !episode) return;
      episodeBonus[0] += episode.performanceBonus;
      episodeBonus[1] += episode.techniqueBonus;
      episodeBonus[2] += episode.staminaBonus;
    });
    const rankBonus = [0, 0, 0];
    for (const lesson of extras?.masterLessons ?? []) {
      if (lesson.masterRank > masterRank) continue;
      lesson.power.forEach((value, index) => (rankBonus[index] += value));
    }
    const values = base.map(
      (value, index) => value + trainedBonus[index] + episodeBonus[index] + rankBonus[index]
    );
    return {
      performance: values[0],
      technique: values[1],
      stamina: values[2],
      power: values[0] + values[1] + values[2]
    };
  });

  const lesson = $derived(extras?.masterLessons.find((entry) => entry.masterRank === masterRank));
  const lessonRewards = $derived(extras?.masterLessonRewards[masterRank] ?? []);

  const releaseAt = $derived(card ? (card.releaseAt ?? card.archivePublishedAt) : null);
  const event = $derived(events[0] ?? null);
  const supplyType = $derived(card?.cardSupplyType ?? "unknown");

  const resourceLabel = (detail: {
    resourceType: string | null;
    resourceName?: string | null;
  }): string => {
    if (detail.resourceName) return detail.resourceName;
    const type = detail.resourceType ?? "";
    const key = `card.resource.${type}`;
    const text = t(key);
    return text === key ? formatUnitFallbackLabel(type) : text;
  };
  const materialName = (id: number): string =>
    extras?.materialNames[id] ?? `${t("card.resource.material")} ${id}`;

  let episodeTab = $state("0");
  const episodeHeading = $derived(
    episodes.length > 1 ? t("card.sideStory.plural") : t("card.sideStory")
  );
  const star = (index: number) => index;
  const thumbCell =
    "block max-w-full basis-full pt-4 pl-4 sm:max-w-1/2 sm:basis-1/2 md:max-w-5/12 md:basis-5/12 lg:max-w-1/3 lg:basis-1/3";
</script>

<!-- The link-preview tags come from the root layout. -->
<svelte:head>
  <title>{data.seo ? data.seo.pageTitle : documentTitle}</title>
  {#if !data.seo && (status === "missing" || status === "error")}
    <meta name="robots" content="noindex" />
  {/if}
</svelte:head>

{#if status === "loading"}
  <div class="cv-body1" role="status">{tf("card.loadingDetail", { id: data.cardId })}</div>
{:else}
  <ClassicSection title={heading} headingLevel={1} maxWidth="md">
    {#if status !== "ready" || !card}
      <div class="cv-alert cv-alert--error" role="alert">
        <span class="cv-alert__message">
          {status === "missing"
            ? otherRegions.length > 0
              ? t("cardUnavailableInCurrentRegion")
              : tf("card.notFound", { id: data.cardId })
            : t("failedToLoadCardData")}
        </span>
      </div>
      {#if status === "missing"}
        <RegionElsewhere
          label={t("card.regions")}
          regions={otherRegions}
          hrefFor={(other) =>
            resolve("/(classic)/card/[region]/[id]", { region: other, id: data.cardId })}
        />
      {/if}
    {:else}
      {#if artTabs.length > 0}
        <DetailImageTabs
          tabs={artTabs}
          bind:value={artTab}
          idPrefix="card-art"
          ariaLabel={t("card.tab.caption")}
          viewerLabels={labels.viewer}
          gallery={{ label: t("cardGallery.button"), load: loadGallery }}
          openInNewWindow
        />
      {/if}
      <GridOut>
        <DetailRow label={labels.field.id} value={card.id} />
        <DetailRow label={labels.field.title}>
          <ContentTrans original={card.title} contentKey={`card_prefix:${card.id}`} align="right" />
        </DetailRow>
        {#if card.gachaPhrase && card.gachaPhrase !== "-"}
          <DetailRow label={t("card.gachaPhrase")}>
            <!-- The phrase (one or two lines, by mode) takes the width; on a narrow row the
                 buttons move under it instead of squeezing it to a column. -->
            <span class="flex flex-wrap items-center justify-end gap-2">
              <span class="min-w-0 flex-[1_1_10rem]">
                <ContentTrans
                  original={card.gachaPhrase}
                  contentKey={`card_gacha_phrase:${card.id}`}
                  align="right"
                />
              </span>
              {#if card.assetBundleName}
                <span class="shrink-0">
                  <AudioPlayButton
                    url={getCardGachaVoiceAssetURL(card.assetBundleName, region)}
                    labels={labels.audio}
                  />
                </span>
              {/if}
            </span>
          </DetailRow>
        {/if}
        <DetailRow label={t("card.supplyType")} value={t(`card.supply.${supplyType}`)} />
        {#if characterId !== null}
          <DetailRow label={labels.field.character}>
            <LinkNoDecoration
              href={resolve("/(classic)/character/[region]/[id]", {
                region,
                id: String(characterId)
              })}
            >
              <span class="flex items-center justify-end gap-2">
                <span class="cv-body1">
                  <ContentTrans
                    original={characterName}
                    contentKey={`character_name:${characterId}`}
                    align="right"
                  />
                </span>
                {#if characterIconURL(characterId)}
                  <img
                    src={characterIconURL(characterId)}
                    alt={characterLabel}
                    class="mx-0.5 max-w-8"
                  />
                {/if}
              </span>
            </LinkNoDecoration>
          </DetailRow>
        {/if}
        {#if characterUnit}
          <DetailRow label={labels.field.unit}>
            <LinkNoDecoration
              href={resolve("/(classic)/unit/[region]/[unit]", {
                region,
                unit: String(characterUnit)
              })}
            >
              <span class="flex items-center justify-end gap-2">
                <span class="cv-body1">
                  <ContentTrans
                    original={unitName(characterUnit)}
                    contentKey={`unit_profile:${characterUnit}.name`}
                    align="right"
                  />
                </span>
                {#if unitLogoURL(characterUnit)}
                  <img
                    src={unitLogoURL(characterUnit)}
                    alt={characterUnit}
                    class="mx-0.5 max-w-8"
                  />
                {/if}
              </span>
            </LinkNoDecoration>
          </DetailRow>
        {/if}
        {#if card.supportUnit && card.supportUnit !== "none"}
          <DetailRow label={labels.field.supportUnit}>
            <LinkNoDecoration
              href={resolve("/(classic)/unit/[region]/[unit]", {
                region,
                unit: String(card.supportUnit)
              })}
              hover={false}
            >
              <span class="flex items-center justify-end gap-2">
                <span class="cv-body1">
                  <ContentTrans
                    original={unitName(card.supportUnit)}
                    contentKey={`unit_profile:${card.supportUnit}.name`}
                    align="right"
                  />
                </span>
                {#if unitLogoURL(card.supportUnit)}
                  <img
                    src={unitLogoURL(card.supportUnit)}
                    alt={card.supportUnit}
                    class="mx-0.5 max-w-8"
                  />
                {/if}
              </span>
            </LinkNoDecoration>
          </DetailRow>
        {/if}
        {#if card.attr}
          <DetailRow label={labels.field.attribute}>
            <span class="flex items-center justify-end gap-2">
              <span class="cv-body1 capitalize">{card.attr}</span>
              {#if attributeIconURL(card.attr)}
                <img src={attributeIconURL(card.attr)} alt={card.attr} class="mx-0.5 max-w-8" />
              {/if}
            </span>
          </DetailRow>
        {/if}
        {#if event}
          <DetailRow label={t("card.event")}>
            <LinkNoDecoration
              href={resolve("/(classic)/event/[region]/[id]", { region, id: String(event.id) })}
            >
              <ContentTrans
                original={event.title}
                contentKey={`event_name:${event.id}`}
                align="right"
              />
            </LinkNoDecoration>
          </DetailRow>
        {/if}
        <DetailRow label={labels.field.startAt}>
          <DateTimeText value={releaseAt} />
        </DetailRow>
        <DetailRow label={labels.field.rarity}>
          <span class="flex items-center justify-end">
            {#each Array.from( { length: cardStarCount(card) }, (_, index) => star(index) ) as index (index)}
              <img
                src={cardStarURL(card, cardLevel > maxNormalLevel)}
                alt={`star-${index}`}
                class="mx-0.5 max-w-8"
              />
            {/each}
          </span>
        </DetailRow>
        <dl class="cv-grid-out-row">
          <dt class="cv-grid-out-label">{t("card.thumb")}</dt>
          <dd class="cv-grid-out-value max-w-1/3 shrink-0 basis-1/3">
            <span class="-mt-4 -ml-4 flex w-[calc(100%+16px)] flex-wrap justify-end">
              {#if !trainedOnly}
                <span class={thumbCell}>
                  <CardThumb {card} alt={`${card.title} ${t("card.normal")}`} />
                </span>
              {/if}
              {#if hasTrainedArt}
                <span class={thumbCell}>
                  <CardThumb {card} trained alt={`${card.title} ${t("card.trained")}`} />
                </span>
              {/if}
            </span>
          </dd>
        </dl>
        <hr class="cv-grid-out-divider" />
        {#if extras?.cutInMusic}
          <DetailRow label={t("card.specialCutIn")}>
            <LinkNoDecoration
              href={resolve("/(classic)/music/[region]/[id]", {
                region,
                id: String(extras.cutInMusic.id)
              })}
            >
              <span class="cv-body1">{extras.cutInMusic.title}</span>
            </LinkNoDecoration>
          </DetailRow>
        {/if}
        <RegionChipsRow
          label={t("card.regions")}
          {regions}
          current={region}
          hrefFor={(other) =>
            resolve("/(classic)/card/[region]/[id]", {
              region: other,
              id: card?.id ?? data.cardId
            })}
        />
        {#if card.assetBundleName}
          <DetailRow label={t("internalResourceCodeLabel")}>
            <code class="cv-body2 break-all">{card.assetBundleName}</code>
          </DetailRow>
        {/if}
      </GridOut>
      {#if debugJson}
        <div class="flex justify-end">
          <button
            type="button"
            class="cv-button cv-button--small"
            aria-haspopup="dialog"
            onclick={() => (debugOpen = true)}
          >
            <Icon icon="mdi:code-json" class="size-5" aria-hidden="true" />
            {t("debugJsonButton")}
          </button>
        </div>
        <Dialog bind:open={debugOpen} title={t("debugCardJsonTitle")} maxWidth="lg" fullWidth>
          <pre class="cv-body2 max-h-[70vh] overflow-auto"><code>{debugJson}</code></pre>
          {#snippet actions()}
            <button type="button" class="cv-button" onclick={() => (debugOpen = false)}>
              {t("shared.action.close")}
            </button>
          {/snippet}
        </Dialog>
      {/if}
    {/if}
  </ClassicSection>
{/if}

{#if status === "ready" && card}
  {#if card.skill && normalSkill}
    <ClassicSection title={t("card.skill")} maxWidth="md">
      <div class="cv-paper-container flex flex-col gap-2">
        {@render sliderRow(
          t("card.skillLevel"),
          "card-skill-level",
          skillLevel,
          1,
          skillLevelMax,
          (value) => (skillLevel = value)
        )}
        {#if usesCharacterRank}
          {@render sliderRow(
            t("card.characterRank"),
            "card-character-rank",
            characterRank,
            1,
            extras?.maxCharacterRank ?? 1,
            (value) => (characterRank = value)
          )}
        {/if}
        {#if usesUnitCount}
          {@render sliderRow(
            t("card.unitCount"),
            "card-unit-count",
            unitCount,
            0,
            2,
            (value) => (unitCount = value)
          )}
        {/if}
      </div>
      <GridOut>
        <DetailRow
          label={extras?.trainedSkill
            ? `${t("card.skillName")} (${t("card.normal")})`
            : t("card.skillName")}
        >
          <ContentTrans
            original={card.skill.name ?? ""}
            contentKey={`card_skill_name:${card.id}`}
            align="right"
          />
        </DetailRow>
        <DetailRow label={`${t("card.skillEffect")} (${t("card.normal")})`}>
          <span class="cv-body1 block text-right">{normalSkill.text}</span>
        </DetailRow>
        {#if extras?.trainedSkill && trainedSkill}
          <DetailRow label={`${t("card.skillName")} (${t("card.trained")})`}>
            <span class="cv-body1 block text-right">{extras.trainedSkill.name ?? ""}</span>
          </DetailRow>
          <DetailRow label={`${t("card.skillEffect")} (${t("card.trained")})`}>
            <span class="cv-body1 block text-right">{trainedSkill.text}</span>
          </DetailRow>
        {/if}
      </GridOut>
    </ClassicSection>
  {/if}

  {#if extras && extras.masterLessons.length > 0}
    <ClassicSection title={t("card.masterRank")} maxWidth="md">
      <div class="cv-paper-container flex flex-col gap-2">
        {@render sliderRow(
          t("card.masterRankLevel"),
          "card-master-rank",
          masterRank,
          0,
          masterRankMax,
          (value) => (masterRank = value)
        )}
      </div>
      <GridOut>
        {#if masterRank > 0 && lesson}
          <DetailRow label={t("card.cost")} wrap>
            <span class="flex flex-wrap justify-end gap-2">
              {#each lesson.costs as cost (cost.resourceId)}
                <MaterialIcon
                  materialId={cost.resourceId}
                  quantity={cost.quantity}
                  {region}
                  label={cost.name ?? materialName(cost.resourceId)}
                  justify="center"
                />
              {/each}
            </span>
          </DetailRow>
        {/if}
        {#if lessonRewards.length > 0}
          <DetailRow label={t("card.rewards")} wrap>
            <ResourceBox
              details={lessonRewards}
              {region}
              labelOf={resourceLabel}
              justifyContent="flex-end"
            />
          </DetailRow>
        {/if}
      </GridOut>
    </ClassicSection>
  {/if}

  <ClassicSection title={t("card.stats")} maxWidth="md">
    <div class="cv-paper-container flex flex-col gap-2">
      {@render sliderRow(
        t("card.cardLevel"),
        "card-level",
        cardLevel,
        1,
        maxCardLevel,
        (value) => (cardLevel = value),
        hasTrainedArt
          ? [
              { value: maxNormalLevel, label: t("card.normal") },
              { value: maxCardLevel, label: t("card.trained") }
            ]
          : [{ value: maxNormalLevel, label: t("card.normal") }]
      )}
      {#if episodes.length > 0}
        <div class="flex flex-wrap items-center justify-between">
          <span class="cv-body1 w-full md:w-2/12 md:text-right">{t("card.sideStory")}</span>
          <div class="flex w-full flex-wrap gap-2 md:w-9/12">
            {#if episodes[0]}
              <FilterChip
                selected={sideStory1}
                label={t("card.sideStory1Unlocked")}
                onclick={() => (sideStory1 = !sideStory1)}
              />
            {/if}
            {#if episodes[1]}
              <FilterChip
                selected={sideStory2}
                label={t("card.sideStory2Unlocked")}
                onclick={() => (sideStory2 = !sideStory2)}
              />
            {/if}
          </div>
        </div>
      {/if}
    </div>
    {#if params && params.parameters.length > 0}
      <GridOut>
        <DetailRow label={t("card.performance")} value={stats.performance} />
        <DetailRow label={t("card.technique")} value={stats.technique} />
        <DetailRow label={t("card.stamina")} value={stats.stamina} />
        <DetailRow label={t("card.power")} value={stats.power} />
      </GridOut>
    {/if}
  </ClassicSection>

  {#if episodes.length > 0}
    <ClassicSection title={episodeHeading} maxWidth="md">
      <div class="cv-paper-container">
        {#snippet episodeTabLabel(tab: ClassicTab)}
          {@const episode = episodes[Number(tab.value)]}
          <ContentTrans
            original={episode.title}
            contentKey={`card_episode_title:${episode.title}`}
            variant="body2"
            translatedVariant="body2"
          />
        {/snippet}
        <Tabs
          tabs={episodes.map((episode, index) => ({
            value: String(index),
            label: pageContentTransText(`card_episode_title:${episode.title}`, episode.title),
            content: episodeTabLabel
          }))}
          bind:value={episodeTab}
          idPrefix="card-episode"
          ariaLabel={episodeHeading}
          variant="scrollable"
        />
      </div>
      {#each episodes as episode, index (episode.id)}
        <TabPanel idPrefix="card-episode" value={String(index)} selected={episodeTab}>
          <GridOut>
            <DetailRow label={t("card.releaseCondition")}>
              <ContentTrans original={episode.releaseConditionSentence ?? ""} align="right" />
            </DetailRow>
            <DetailRow label={t("card.releaseCosts")} wrap>
              <span class="flex flex-wrap justify-end gap-2">
                {#each extras?.episodeItems[episode.id]?.costs ?? [] as cost (cost.resourceId)}
                  <MaterialIcon
                    materialId={cost.resourceId}
                    quantity={cost.quantity}
                    {region}
                    label={materialName(cost.resourceId)}
                    justify="center"
                  />
                {/each}
              </span>
            </DetailRow>
            <DetailRow label={t("card.rewards")} wrap>
              <span class="flex flex-wrap justify-end gap-2">
                {#each extras?.episodeItems[episode.id]?.rewardBoxIds ?? [] as boxId (boxId)}
                  <ResourceBox
                    details={extras?.episodeRewards[boxId] ?? []}
                    {region}
                    labelOf={resourceLabel}
                    justifyContent="center"
                  />
                {/each}
              </span>
            </DetailRow>
            {@const textHref = cardStoryTextHref(region, episode.id)}
            {@const live2dHref = cardStoryLive2dHref(region, characterId, card.id, episode.id)}
            {#if textHref || live2dHref}
              <DetailRow label={t("card.storyReader")}>
                <span class="flex items-center justify-end">
                  {#if textHref}
                    <LinkNoDecoration href={textHref}>
                      <span class="cv-subtitle1 inline-flex items-center">
                        {t("card.storyReaderText")}
                        <Icon icon="mdi:open-in-new" width="24" height="24" aria-hidden="true" />
                      </span>
                    </LinkNoDecoration>
                  {/if}
                  {#if textHref && live2dHref}
                    <hr class="cv-divider cv-divider--vertical mx-2 self-stretch" />
                  {/if}
                  {#if live2dHref}
                    <LinkNoDecoration href={live2dHref}>
                      <span class="cv-subtitle1 inline-flex items-center">
                        {t("shared.nav.storyReader.live2d")}
                        <Icon icon="mdi:open-in-new" width="24" height="24" aria-hidden="true" />
                      </span>
                    </LinkNoDecoration>
                  {/if}
                </span>
              </DetailRow>
            {/if}
          </GridOut>
        </TabPanel>
      {/each}
    </ClassicSection>
  {/if}

  {#if gachas.length > 0}
    <ClassicSection title={t("card.gacha")} maxWidth="md">
      <ul class="cv-list cv-paper cv-elevation-1">
        {#each gachas as gacha (gacha.id)}
          <li>
            <a
              class="cv-list-item-button"
              href={resolve("/(classic)/gacha/[region]/[id]", { region, id: String(gacha.id) })}
            >
              <span class="cv-list-item-text">
                <span class="cv-list-item-text__primary">{gacha.name ?? `#${gacha.id}`}</span>
                <span class="cv-list-item-text__secondary">
                  <DateTimeText value={gacha.startAt} />
                </span>
              </span>
            </a>
          </li>
        {/each}
      </ul>
    </ClassicSection>
  {/if}
{/if}

<CommentSection
  comments={data.comments}
  locale={text.locale}
  labels={{
    title: t("comment.title"),
    noComment: t("comment.noCommentYet"),
    report: t("comment.reportAbuse")
  }}
/>

{#snippet sliderRow(
  label: string,
  id: string,
  value: number,
  min: number,
  max: number,
  onchange: (value: number) => void,
  marks: { value: number; label: string }[] = []
)}
  <div class="flex flex-wrap items-center justify-between">
    <span id={`${id}-label`} class="cv-body1 w-full md:w-2/12 md:text-right">{label}</span>
    <div class="w-full md:w-9/12 md:pr-10">
      <ClassicSlider {value} {min} {max} {marks} {onchange} ariaLabelledby={`${id}-label`} />
    </div>
  </div>
{/snippet}
