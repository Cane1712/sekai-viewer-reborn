<script lang="ts">
  import "#classic/icons/routes/home.js";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { pickerStoryTypes } from "#lib/story/story-picker.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  const text = getClassicText();
  const t = $derived(text.t);

  const studios = $derived([
    {
      key: "live2d",
      href: resolve("/(classic)/live2d"),
      icon: "mdi:account-box-multiple",
      title: t("home.tracks.live2d.title"),
      description: t("home.tracks.live2d.description"),
      action: t("home.tracks.live2d.action")
    },
    {
      key: "chibi",
      href: resolve("/(classic)/chibi"),
      icon: "mdi:human-handsup",
      title: t("home.tracks.chibi.title"),
      description: t("home.tracks.chibi.description"),
      action: t("home.tracks.chibi.action")
    }
  ]);
</script>

<ClassicPage title={t("home.title")} documentTitle={t("home.title")}>
  <p class="cv-typography cv-body1 cv-text-secondary mb-4">{t("home.tagline")}</p>
  <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
    <article class="cv-card flex flex-col" aria-labelledby="home-story">
      <div class="cv-card-content flex flex-col gap-2">
        <div class="flex items-center gap-2">
          <Icon icon="mdi:message-text" class="size-6 text-(--cv-primary)" aria-hidden="true" />
          <h2 id="home-story" class="cv-typography cv-h6">{t("shared.shell.storyReader")}</h2>
        </div>
        <p class="cv-typography cv-body2 cv-text-secondary">
          {t("home.tracks.storyReader.description")}
        </p>
      </div>
      <ul class="cv-list cv-list--dense" role="list">
        {#each pickerStoryTypes as type (type)}
          <li>
            <a
              class="cv-list-item-button cv-list-item-button--dense"
              href={resolve("/(classic)/story-reader/[storyType]", { storyType: type })}
            >
              <span class="cv-list-item-text">{t(`storyReader.storyType.${type}`)}</span>
              <Icon icon="mdi:chevron-right" class="size-5 opacity-60" aria-hidden="true" />
            </a>
          </li>
        {/each}
      </ul>
    </article>
    {#each studios as studio (studio.key)}
      <article class="cv-card flex flex-col" aria-labelledby={`home-${studio.key}`}>
        <div class="cv-card-content flex flex-1 flex-col gap-2">
          <div class="flex items-center gap-2">
            <Icon icon={studio.icon} class="size-6 text-(--cv-primary)" aria-hidden="true" />
            <h2 id={`home-${studio.key}`} class="cv-typography cv-h6">{studio.title}</h2>
          </div>
          <p class="cv-typography cv-body2 cv-text-secondary">{studio.description}</p>
        </div>
        <div class="cv-card-actions">
          <a class="cv-button cv-button--primary" href={studio.href}>
            {studio.action}
          </a>
        </div>
      </article>
    {/each}
  </div>
  <p class="cv-typography cv-body2 cv-text-secondary mt-4">
    <span class="cv-bold">{t("home.tracks.assetViewer.title")}</span>
    ({t("home.tracks.assetViewer.badge")}): {t("home.tracks.assetViewer.description")}
  </p>
</ClassicPage>
