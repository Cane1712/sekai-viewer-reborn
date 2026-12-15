<!-- The newest cards, songs and gachas of the region. The data is streamed, so the sections
     above paint first. -->
<script lang="ts" module>
  export type HomeLatestLabels = {
    title: string;
    /** Contains `{region}`. */
    caption: string;
    loading: string;
    loadFailed: string;
    noData: string;
    permanent: string;
    viewAll: string;
    /** Contains `{section}`. */
    viewAllSection: string;
    cards: string;
    songs: string;
    gachas: string;
  };
</script>

<script lang="ts">
  import {
    getGachaBannerAssetURL,
    getGachaLogoAssetURL,
    getMusicAssetServer,
    getMusicJacketAssetURL
  } from "#content/lib/assets/index.js";
  import HomeLatestCardArt from "#content/lib/components/card/HomeLatestCardArt.svelte";
  import AssetImage from "#content/lib/components/shared/AssetImage.svelte";
  import {
    formatShortDate,
    formatShortDateRange,
    getLatestCardArt,
    HOME_LATEST_CARD_COUNT
  } from "#content/lib/domain/home-latest.js";
  import type { RegionLatestData } from "#content/lib/server/home-page-data.js";
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { resolve } from "$app/paths";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";

  type Props = {
    latest: Promise<RegionLatestData>;
    labels: HomeLatestLabels;
    uiLocale: string;
  };

  let { latest, labels, uiLocale }: Props = $props();

  const dateTimeFormat = getDateTimeFormatContext();
</script>

{#snippet subHeader(title: string, href: string)}
  <div class="mb-2 flex items-baseline justify-between gap-2">
    <h3 class="cv-h6">{title}</h3>
    <a
      class="cv-link cv-link--primary cv-body2"
      {href}
      aria-label={labels.viewAllSection.replace("{section}", title)}>{labels.viewAll}</a
    >
  </div>
{/snippet}

<section aria-labelledby="home-latest-data-title">
  <h2 id="home-latest-data-title" class="cv-page-header">{labels.title}</h2>
  <div class="cv-container-content">
    {#await latest}
      <div role="status" aria-busy="true" aria-label={labels.loading}>
        <div class="grid grid-cols-2 gap-2 md:grid-cols-4" aria-hidden="true">
          {#each [1, 2, 3, 4] as skeleton (skeleton)}
            <span class="cv-skeleton cv-skeleton--rectangular block aspect-video"></span>
          {/each}
        </div>
      </div>
    {:then data}
      {#if data.cards.length === 0 && data.musics.length === 0 && data.gachas.length === 0}
        <p class="cv-body2 cv-text-secondary">{labels.noData}</p>
      {:else}
        <p class="cv-body2 cv-text-secondary mb-2">
          {labels.caption.replace("{region}", data.region.toUpperCase())}
        </p>
        <div class="flex flex-col gap-4">
          {#if data.cards.length > 0}
            <div class="min-w-0">
              {@render subHeader(
                labels.cards,
                resolve("/(classic)/cards/[region]", { region: data.region })
              )}
              <ul class="grid grid-cols-2 gap-2 md:grid-cols-4">
                {#each data.cards.slice(0, HOME_LATEST_CARD_COUNT) as card (card.id)}
                  <li class="min-w-0">
                    <a
                      class="cv-card cv-link-plain block"
                      href={resolve("/(classic)/card/[region]/[id]", {
                        region: data.region,
                        id: card.id
                      })}
                    >
                      <span class="relative isolate block aspect-video overflow-hidden">
                        <HomeLatestCardArt
                          {card}
                          art={getLatestCardArt(card, data.region)}
                          fallbackLabel={card.id}
                        />
                      </span>
                      <span class="cv-card-content block py-2!">
                        {#if card.prefix}
                          <ContentTrans
                            variant="body2"
                            class="truncate font-medium"
                            original={card.prefix}
                            contentKey={`card_prefix:${card.id}`}
                            reserveSecondLine
                          />
                        {:else}
                          <span class="cv-body2 block truncate font-medium">{card.id}</span>
                        {/if}
                        {#if card.characterName}
                          <span class="cv-caption cv-text-secondary block truncate"
                            >{card.characterName}</span
                          >
                        {/if}
                      </span>
                    </a>
                  </li>
                {/each}
              </ul>
            </div>
          {/if}
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            {#if data.musics.length > 0}
              <div class="min-w-0">
                {@render subHeader(
                  labels.songs,
                  resolve("/(classic)/musics/[region]", { region: data.region })
                )}
                <ul class="cv-card">
                  {#each data.musics as music, index (music.id)}
                    {@const published = formatShortDate(
                      music.publishedAt,
                      uiLocale,
                      dateTimeFormat
                    )}
                    <li class={index > 0 ? "border-t border-(--cv-divider)" : undefined}>
                      <a
                        class="cv-link-plain flex min-w-0 items-center gap-3 p-2"
                        href={resolve("/(classic)/music/[region]/[id]", {
                          region: data.region,
                          id: String(music.id)
                        })}
                      >
                        <span class="block size-14 shrink-0 overflow-hidden">
                          {#if music.assetBundleName}
                            <AssetImage
                              src={getMusicJacketAssetURL(
                                music.assetBundleName,
                                getMusicAssetServer(data.region, music.availableRegions)
                              )}
                              alt=""
                              loadMode="visible"
                              imageClass="size-full object-cover"
                              buttonClass="block size-full"
                            />
                          {/if}
                        </span>
                        <span class="min-w-0 flex-1">
                          {#if music.title}
                            <ContentTrans
                              class="truncate"
                              original={music.title}
                              contentKey={`music_titles:${music.id}`}
                            />
                          {:else}
                            <span class="cv-body1 block truncate">{music.id}</span>
                          {/if}
                          {#if music.composer}
                            <span class="cv-caption cv-text-secondary block truncate"
                              >{music.composer}</span
                            >
                          {/if}
                        </span>
                        {#if published}
                          <span class="cv-caption cv-text-secondary shrink-0 tabular-nums"
                            >{published}</span
                          >
                        {/if}
                      </a>
                    </li>
                  {/each}
                </ul>
              </div>
            {/if}
            {#if data.gachas.length > 0}
              <div class="min-w-0">
                {@render subHeader(
                  labels.gachas,
                  resolve("/(classic)/gachas/[region]", { region: data.region })
                )}
                <ul class="grid grid-cols-2 gap-2">
                  {#each data.gachas as gacha (gacha.id)}
                    {@const period = formatShortDateRange(
                      gacha.startAt,
                      gacha.endAt,
                      uiLocale,
                      dateTimeFormat,
                      labels.permanent
                    )}
                    <li class="min-w-0">
                      <a
                        class="cv-card cv-link-plain block"
                        href={resolve("/(classic)/gacha/[region]/[id]", {
                          region: data.region,
                          id: String(gacha.id)
                        })}
                      >
                        <span class="block aspect-488/208 overflow-hidden">
                          <AssetImage
                            src={getGachaBannerAssetURL(gacha.id, data.region)}
                            fallbackSrc={gacha.assetBundleName
                              ? getGachaLogoAssetURL(gacha.assetBundleName, data.region)
                              : undefined}
                            alt=""
                            loadMode="visible"
                            imageClass="size-full object-cover"
                            buttonClass="block size-full"
                          />
                        </span>
                        <span class="cv-card-content block py-2!">
                          {#if gacha.name}
                            <ContentTrans
                              variant="body2"
                              class="line-clamp-2 font-medium"
                              original={gacha.name}
                              contentKey={`gacha_name:${gacha.id}`}
                              reserveSecondLine
                            />
                          {:else}
                            <span class="cv-body2 line-clamp-2 font-medium">{gacha.id}</span>
                          {/if}
                          {#if period}
                            <span class="cv-caption cv-text-secondary block tabular-nums"
                              >{period}</span
                            >
                          {/if}
                        </span>
                      </a>
                    </li>
                  {/each}
                </ul>
              </div>
            {/if}
          </div>
        </div>
      {/if}
    {:catch}
      <p class="cv-body2 cv-text-secondary" role="alert">{labels.loadFailed}</p>
    {/await}
  </div>
</section>
