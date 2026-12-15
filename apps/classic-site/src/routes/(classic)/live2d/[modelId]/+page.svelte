<script lang="ts">
  import "#classic/icons/routes/live2d.js";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import L2dViewer from "#classic/components/live2d/L2dViewer.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const routeCatalog = $derived(data.catalog as { status: string } | null);
  const title = $derived(
    data.catalog?.status === "ready" && "model" in data.catalog
      ? data.catalog.model.modelName
      : (data.identity?.modelId ?? "")
  );
</script>

<ClassicPage {title} documentTitleContext={[t("live2d.title")]}>
  <div class="flex flex-wrap items-center gap-4">
    <a class="cv-button cv-button--small" href={resolve("/(classic)/live2d")}>
      <Icon icon="mdi:arrow-left" class="me-1 size-4" aria-hidden="true" />
      {t("live2d.modelSelector.title")}
    </a>
  </div>
  <L2dViewer
    modelList={data.modelList}
    modelId={data.identity?.modelId ?? null}
    catalog={routeCatalog as never}
  />
</ClassicPage>
