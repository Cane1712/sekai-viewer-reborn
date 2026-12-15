<script lang="ts">
  import "#classic/icons/routes/home.js";
  import { PUBLIC_PATREON_URL } from "$app/env/public";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { Countdown } from "@platform/ui-classic";
  import { onMount } from "svelte";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { getStoryReaderHref } from "#lib/media-lab-site.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { getPatreonSupportUrl } from "#lib/support-provider-url.js";
  import { getEventTrackerSiteHref, getMusicRecommenderHref } from "#lib/tools-site.js";
  import { getCelebrations } from "#classic/components/home/celebrations.js";
  import { getHomeBanner } from "#classic/components/home/banner.js";
  import AnnouncementWidget from "#classic/components/home/AnnouncementWidget.svelte";
  import CurrentEventCard from "#classic/components/home/CurrentEventCard.svelte";
  import GameNewsBlock from "#classic/components/home/GameNewsBlock.svelte";
  import HomeLatestStrips from "#classic/components/home/HomeLatestStrips.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const settings = getClassicSettings();

  // The region comes from the URL (`?region=`), so the server renders
  // one page per URL; the layout moves a visitor whose saved region differs to its URL.
  const region = $derived<SupportedRegion>(data.initialRegion);
  const latestLabels = $derived({
    title: t("latestData.title"),
    caption: t("latestData.caption"),
    loading: t("latestData.loading"),
    loadFailed: t("latestData.loadFailed"),
    noData: t("latestData.noData"),
    permanent: t("latestData.permanent"),
    viewAll: t("latestData.viewAll"),
    viewAllSection: t("latestData.viewAllSection"),
    cards: t("navigation.cards"),
    songs: t("navigation.songs"),
    gachas: t("navigation.gachas")
  });
  // Every region's versions at once; the page's region's row is marked. Same order as in
  // Settings and the app bar's region menu.
  const versionRegions = ["jp", "tw", "en", "kr", "cn"] as const satisfies SupportedRegion[];
  const hasVersions = $derived(
    versionRegions.some((code) => data.versionsByRegion[code]?.appVersion)
  );
  const displayAssetVersion = (
    code: SupportedRegion,
    versions: { assetVersion: string | null; cdnVersion: string | null } | null | undefined
  ): string | null =>
    versions?.assetVersion
      ? (code === "tw" || code === "kr" || code === "cn") && versions.cdnVersion
        ? `${versions.assetVersion} - ${versions.cdnVersion}`
        : versions.assetVersion
      : null;

  // Seasonal content follows the visitor's clock, read once mounted. The server render and the
  // hydrating render both show none, so a cached page served on another day hydrates cleanly.
  let now = $state<number | null>(null);
  onMount(() => {
    now = Date.now();
  });
  const celebrations = $derived(now === null ? [] : getCelebrations(now));
  const newYear = $derived(celebrations.find((celebration) => celebration.kind === "newYear"));
  const anniversary = $derived(
    celebrations.find((celebration) => celebration.kind === "anniversary")
  );
  const banner = $derived(getHomeBanner(now));
  const countdownLabels = $derived({
    day: t("countdown.day"),
    hour: t("countdown.hour"),
    minute: t("countdown.minute"),
    second: t("countdown.second")
  });

  // The four MDI shortcut icons (calculator, calendar, Patreon, Discord) render at 16px, the
  // others at 20px. A shortcut into another site is left out while that site is not configured
  // (and the tracker in a region it does not cover).
  type Shortcut = {
    key: string;
    href: string | null;
    icon: string;
    label: string;
    external?: boolean;
    small?: boolean;
  };
  const patreonUrl =
    getPatreonSupportUrl(PUBLIC_PATREON_URL) ?? "https://www.patreon.com/bePatron?u=6503151";
  const shortcutRows = $derived<Shortcut[][]>([
    [
      {
        key: "card",
        href: resolve("/(classic)/cards/[region]", { region }),
        icon: "mdi:aspect-ratio",
        label: t("shared.nav.card")
      },
      {
        key: "music",
        href: resolve("/(classic)/musics/[region]", { region }),
        icon: "mdi:album",
        label: t("shared.nav.music")
      },
      {
        key: "gacha",
        href: resolve("/(classic)/gachas/[region]", { region }),
        icon: "mdi:inbox-arrow-down",
        label: t("shared.nav.gacha")
      },
      {
        key: "event",
        href: resolve("/(classic)/events/[region]", { region }),
        icon: "mdi:calendar-text",
        label: t("shared.nav.event"),
        small: true
      },
      {
        key: "musicRecommend",
        href: getMusicRecommenderHref(),
        icon: "mdi:calculator",
        label: t("shared.nav.musicRecommend"),
        small: true
      },
      {
        key: "mysekaiFixture",
        href: resolve("/(classic)/mysekai/fixtures/[region]", { region }),
        icon: "mdi:home",
        label: t("shared.nav.mysekaiFixture")
      },
      {
        key: "eventTracker",
        href: getEventTrackerSiteHref(region),
        icon: "mdi:chart-timeline-variant",
        label: t("shared.nav.eventTracker")
      },
      {
        key: "storyReader",
        href: getStoryReaderHref(),
        icon: "mdi:message-text",
        label: t("shared.nav.storyReader")
      }
    ],
    [
      {
        key: "settings",
        href: resolve("/(classic)/settings"),
        icon: "mdi:cog",
        label: t("shared.nav.settings")
      },
      {
        key: "translations",
        href: "https://github.com/Sekai-World/sekai-i18n-reborn",
        icon: "mdi:translate",
        label: t("homePage.translations"),
        external: true
      },
      {
        key: "development",
        href: "https://github.com/Sekai-World/sekai-viewer-reborn",
        icon: "mdi:github",
        label: t("homePage.development"),
        external: true
      },
      // A Chinese guide collection, shown to Chinese UI locales only; its label is Chinese in
      // every locale.
      ...(text.locale.toLowerCase().startsWith("zh")
        ? [
            {
              key: "guide",
              href: "https://www.bilibili.com/read/readlist/rl330783",
              icon: "mdi:open-in-new",
              label: "攻略合集（by @xfl33）",
              external: true
            }
          ]
        : []),
      {
        key: "patreon",
        href: patreonUrl,
        icon: "mdi:patreon",
        label: "Patreon",
        external: true,
        small: true
      },
      {
        key: "contributors",
        href: resolve("/(classic)/about"),
        icon: "mdi:open-in-new",
        label: t("homePage.contributors")
      },
      {
        key: "changelog",
        href: resolve("/(classic)/updates"),
        icon: "mdi:open-in-new",
        label: t("homePage.changelog")
      }
    ],
    [
      {
        key: "twitter",
        href: "https://www.twitter.com/SekaiViewer",
        icon: "mdi:twitter",
        label: "@SekaiViewer",
        external: true
      },
      {
        key: "discord",
        href: "https://discord.gg/xcDBRMd",
        icon: "mdi:discord",
        label: "Sekai Viewer",
        external: true,
        small: true
      }
    ]
  ]);
</script>

<svelte:head>
  <title>{createPageTitle(t("homePage.title"))}</title>
</svelte:head>

<h1 class="sr-only">Sekai Viewer</h1>

<div class="cv-container-content">
  <!-- Both seasonal boxes always render; each is empty outside its window. -->
  <div class="flex flex-col items-center py-[1%]">
    {#if newYear}
      <p class="cv-h4 text-center">
        {newYear.phase === "greeting" ? t("homePage.happyNewYear") : t("homePage.newYearCountdown")}
      </p>
      {#if newYear.phase === "countdown"}
        <Countdown to={newYear.at} labels={countdownLabels} ariaLabel={t("countdown.label")} />
      {/if}
    {/if}
  </div>
  <div class="flex flex-col items-center py-[1%]">
    {#if anniversary && anniversary.kind === "anniversary"}
      <p class="cv-h4 text-center">
        {(anniversary.phase === "greeting"
          ? t("homePage.happyAnniversary")
          : t("homePage.anniversaryCountdown")
        ).replace("{year}", anniversary.ordinal)}
      </p>
      {#if anniversary.phase === "countdown"}
        <Countdown to={anniversary.at} labels={countdownLabels} ariaLabel={t("countdown.label")} />
      {/if}
    {/if}
  </div>
  <div class="flex justify-center">
    <div class="w-full md:w-8/12 lg:w-6/12">
      <img
        src={banner}
        alt="banner"
        class="inline h-auto w-full align-baseline"
        width="1500"
        height="500"
      />
    </div>
  </div>
  <div class="cv-alert cv-alert--info my-2" role="note">
    <span class="cv-alert__icon"><Icon icon="mdi:information-outline" aria-hidden="true" /></span>
    <div class="cv-alert__message">{t("homePage.disclaimer")}</div>
  </div>
</div>

<h2 class="cv-page-header">{t("homePage.shortcuts")}</h2>
<div class="cv-container-content">
  <nav class="flex flex-col gap-4" aria-label={t("homePage.shortcuts")}>
    {#each shortcutRows as row, rowIndex (rowIndex)}
      <ul class="flex flex-wrap gap-x-4 gap-y-2">
        {#each row.filter((shortcut) => shortcut.href !== null) as shortcut (shortcut.key)}
          <li>
            <a
              class="cv-link cv-link--primary inline-flex items-start"
              href={shortcut.href}
              target={shortcut.external ? "_blank" : undefined}
              rel={shortcut.external ? "noopener noreferrer" : undefined}
            >
              <Icon
                icon={shortcut.icon}
                class={shortcut.small ? "mt-[3px] size-4 shrink-0" : "size-5 shrink-0"}
                aria-hidden="true"
              />{shortcut.label}
            </a>
          </li>
        {/each}
      </ul>
    {/each}
  </nav>
</div>

{#if hasVersions}
  <h2 id="home-version-info" class="cv-page-header">{t("homePage.versionInfo")}</h2>
  <div class="cv-container-content">
    <div class="cv-table-container">
      <table class="cv-table cv-table--small" aria-labelledby="home-version-info">
        <thead>
          <tr>
            <td><span class="sr-only">{t("settings.serverRegion")}</span></td>
            <th scope="col">{t("homePage.gameClientVersion")}</th>
            <th scope="col">{t("homePage.dataVersion")}</th>
            <th scope="col">{t("homePage.assetVersion")}</th>
            <th scope="col">{t("homePage.multiPlayerVersion")}</th>
          </tr>
        </thead>
        <tbody class="whitespace-nowrap">
          {#each versionRegions as code (code)}
            {@const versions = data.versionsByRegion[code] ?? null}
            <tr
              class={code === region ? "bg-(--cv-action-selected)" : undefined}
              aria-current={code === region ? "true" : undefined}
            >
              <th scope="row" class="font-medium!"
                ><abbr class="no-underline" title={t(`settings.region.${code}`)}
                  >{code.toUpperCase()}</abbr
                ></th
              >
              <td>{versions?.appVersion ?? "-"}</td>
              <td>{versions?.dataVersion ?? "-"}</td>
              <td>{displayAssetVersion(code, versions) ?? "-"}</td>
              <td>
                {#await data.multiPlayVersions then multiPlay}
                  {multiPlay[code] ?? "-"}
                {/await}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
{/if}

<div class="grid grid-cols-1 gap-2 md:grid-cols-2">
  <div class="min-w-0">
    {#await data.initialCard}
      <CurrentEventCard {region} event={null} {t} loading />
    {:then card}
      <CurrentEventCard
        region={card.region}
        event={card.event}
        unitProfiles={card.unitProfiles}
        uiLocale={text.locale}
        extraLabels={{
          status: {
            upcoming: t("currentEvent.status.upcoming"),
            ongoing: t("currentEvent.status.ongoing"),
            ended: t("currentEvent.status.ended")
          },
          elapsed: t("currentEvent.elapsed"),
          details: t("currentEvent.details")
        }}
        {t}
        message={t(card.error ?? card.noEventMessage ?? "noCurrentEventData")}
      />
    {:catch}
      <CurrentEventCard {region} event={null} {t} message={t("homeEventDataRequestFailed")} />
    {/await}
  </div>
  <div class="min-w-0">
    <AnnouncementWidget announcements={data.announcements} {t} uiLocale={text.locale} />
  </div>
</div>

<h2 class="cv-page-header">{t("homePage.gameNews")}</h2>
<div class="cv-container-content">
  {#key region}
    <GameNewsBlock
      news={data.initialNews}
      {t}
      uiLocale={text.locale}
      showSpoiler={settings.contentDisplay.showSpoilerContent}
      idPrefix="home-game-news"
    />
  {/key}
</div>

{#key region}
  <HomeLatestStrips latest={data.initialLatestData} labels={latestLabels} uiLocale={text.locale} />
{/key}
