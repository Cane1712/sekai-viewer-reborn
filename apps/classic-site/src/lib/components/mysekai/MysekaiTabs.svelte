<!-- The drawer links only the fixture list; these tabs reach the other MySekai list pages. -->
<script lang="ts" module>
  export const mysekaiListPages = [
    "fixtures",
    "materials",
    "photoFrames",
    "shop",
    "soundtracks"
  ] as const;
  export type MysekaiListPage = (typeof mysekaiListPages)[number];
</script>

<script lang="ts">
  import { resolve } from "$app/paths";
  import { Tabs } from "@platform/ui-classic";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  type Props = {
    current: MysekaiListPage;
    region: string;
  };

  let { current, region }: Props = $props();

  const text = getClassicText();
  const t = $derived(text.t);

  const hrefOf = (target: MysekaiListPage): string => {
    switch (target) {
      case "fixtures":
        return resolve("/(classic)/mysekai/fixtures/[region]", { region });
      case "materials":
        return resolve("/(classic)/mysekai/materials/[region]", { region });
      case "photoFrames":
        return resolve("/(classic)/mysekai/photo-frames/[region]", { region });
      case "shop":
        return resolve("/(classic)/mysekai/shop/[region]", { region });
      case "soundtracks":
        return resolve("/(classic)/mysekai/soundtracks/[region]", { region });
    }
  };

  const tabLabel = (target: MysekaiListPage): string => {
    switch (target) {
      case "fixtures":
        return t("mysekai.tab.fixtures");
      case "materials":
        return t("mysekai.tab.materials");
      case "photoFrames":
        return t("mysekai.tab.photoFrames");
      case "shop":
        return t("mysekai.tab.shop");
      case "soundtracks":
        return t("mysekai.tab.soundtracks");
    }
  };

  const tabs = $derived(
    mysekaiListPages.map((target) => ({
      value: target,
      label: tabLabel(target),
      href: hrefOf(target)
    }))
  );
</script>

<Tabs
  {tabs}
  value={current}
  idPrefix="mysekai-pages"
  variant="scrollable"
  divider
  ariaLabel={t("mysekai.tabs")}
  class="mb-4"
/>
