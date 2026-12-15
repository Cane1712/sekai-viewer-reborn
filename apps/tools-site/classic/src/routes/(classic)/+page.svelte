<script lang="ts">
  import "#classic/icons/routes/home.js";
  import Icon from "@iconify/svelte";
  import { resolve } from "$app/paths";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import RegionEventsList from "#classic/components/home/RegionEventsList.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import { resolveTrackerRegion } from "#classic/legacy-routes.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const settings = getClassicSettings();

  const tools = $derived([
    {
      id: "tracker",
      href: resolve("/(classic)/tracker/[region]", {
        region: resolveTrackerRegion(settings.preferredRegion)
      }),
      icon: "mdi:chart-line",
      name: t("shared.shell.eventTracker"),
      description: t("home.tool.tracker.description"),
      features: [
        t("home.tool.tracker.feature.live"),
        t("home.tool.tracker.feature.goal"),
        t("home.tool.tracker.feature.history")
      ]
    },
    {
      id: "recommender",
      href: resolve("/(classic)/music-recommender"),
      icon: "mdi:playlist-music-outline",
      name: t("shared.shell.musicRecommender"),
      description: t("home.tool.recommender.description"),
      features: [
        t("home.tool.recommender.feature.solo"),
        t("home.tool.recommender.feature.auto"),
        t("home.tool.recommender.feature.plan")
      ]
    },
    {
      id: "planner",
      href: resolve("/(classic)/event_calc"),
      icon: "mdi:calculator",
      name: t("shared.nav.eventCalc"),
      description: t("home.tool.planner.description"),
      features: []
    }
  ]);
</script>

<ClassicPage title={t("home.title")}>
  <p class="cv-body1 cv-text-secondary">{t("home.description")}</p>
</ClassicPage>

<ClassicSection title={t("home.regionsOverviewTitle")}>
  <RegionEventsList events={data.events} />
</ClassicSection>

<ClassicSection title={t("home.toolsTitle")}>
  <ul class="tools-home-grid">
    {#each tools as tool (tool.id)}
      <li class="cv-card cv-card--outlined tools-home-card">
        <div class="cv-card-header">
          <span class="cv-avatar cv-card-header__avatar" aria-hidden="true">
            <Icon icon={tool.icon} />
          </span>
          <div class="cv-card-header__content">
            <h3 class="cv-card-header__title cv-h6">{tool.name}</h3>
          </div>
        </div>
        <div class="cv-card-content">
          <p class="cv-body2 cv-text-secondary">{tool.description}</p>
          {#if tool.features.length > 0}
            <ul class="tools-home-features" aria-label={t("home.toolFeatures")}>
              {#each tool.features as feature (feature)}
                <li class="cv-chip cv-chip--small cv-chip--outlined">
                  <span class="cv-chip__label">{feature}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
        <div class="cv-card-actions">
          <a
            class="cv-button cv-button--contained cv-button--primary"
            href={tool.href}
            aria-label={t("home.openToolLabel").replace("{tool}", tool.name)}
            >{t("home.openTool")}</a
          >
        </div>
      </li>
    {/each}
  </ul>
</ClassicSection>

<style>
  .tools-home-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tools-home-card {
    display: flex;
    flex-direction: column;
  }
  .tools-home-card .cv-card-content {
    flex: 1;
  }
  .tools-home-features {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
  }
</style>
