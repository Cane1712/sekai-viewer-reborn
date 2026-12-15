<script lang="ts">
  import "#classic/icons/routes/news.js";
  import { regionLabels, type SupportedRegion } from "#content/lib/domain/regions.js";
  import { createPageTitle } from "#content/lib/page-title.js";
  import GameNewsBlock from "#classic/components/home/GameNewsBlock.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const settings = getClassicSettings();
  const region = $derived(data.region as SupportedRegion);
</script>

<svelte:head>
  <title>{createPageTitle(t("homePage.gameNews"), regionLabels[region])}</title>
</svelte:head>

<h1 class="cv-page-header">{t("homePage.gameNews")}</h1>
<div class="cv-container-content">
  {#key region}
    <GameNewsBlock
      news={data.news}
      {t}
      uiLocale={text.locale}
      showSpoiler={settings.contentDisplay.showSpoilerContent}
      idPrefix="game-news"
      pageSize={25}
    />
  {/key}
</div>
