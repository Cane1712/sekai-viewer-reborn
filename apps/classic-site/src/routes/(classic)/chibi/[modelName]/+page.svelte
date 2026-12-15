<script lang="ts">
  import "#classic/icons/routes/chibi.js";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { getChibiModelTitle } from "#media-lab/lib/chibi/chibi-catalog.js";
  import ChibiSceneView from "#classic/components/chibi/ChibiSceneView.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const title = $derived(getChibiModelTitle(data.descriptor.modelName));
</script>

<ClassicPage {title} documentTitleContext={[t("chibi.title")]}>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-4">
      <a class="cv-button cv-button--small" href={resolve("/(classic)/chibi")}>
        <Icon icon="mdi:arrow-left" class="me-1 size-4" aria-hidden="true" />
        {t("chibi.backToChibi")}
      </a>
      <code class="cv-typography cv-caption cv-text-secondary break-all">
        {data.descriptor.modelName}
      </code>
    </div>
    <!-- Keyed: another model's page reuses this component, and the scene starts afresh. -->
    {#key data.descriptor.modelName}
      <ChibiSceneView
        catalog={data.catalog}
        assetBase={data.assetBase}
        initialModels={[data.descriptor.modelName]}
      />
    {/key}
  </div>
</ClassicPage>
