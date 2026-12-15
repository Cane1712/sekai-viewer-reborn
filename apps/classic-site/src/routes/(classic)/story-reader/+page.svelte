<script lang="ts">
  import "#classic/icons/routes/story-reader.js";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { pickerStoryTypeIcons, pickerStoryTypes } from "#media-lab/lib/story/story-picker.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  const text = getClassicText();
  const t = $derived(text.t);
</script>

<ClassicPage title={t("shared.shell.storyReader")} maxWidth="md">
  <p class="cv-typography cv-body2 cv-text-secondary mb-2">
    {t("home.tracks.storyReader.description")}
  </p>
  <nav class="cv-paper cv-elevation-1" aria-label={t("shared.shell.storyReader")}>
    <ul class="cv-list" role="list">
      {#each pickerStoryTypes as type (type)}
        <li>
          <a
            class="cv-list-item-button"
            href={resolve("/(classic)/story-reader/[storyType]", { storyType: type })}
          >
            <span class="cv-list-item-icon">
              <Icon icon={pickerStoryTypeIcons[type]} class="size-6" aria-hidden="true" />
            </span>
            <span class="cv-list-item-text">{t(`storyReader.storyType.${type}`)}</span>
            <Icon icon="mdi:chevron-right" class="size-5 opacity-60" aria-hidden="true" />
          </a>
        </li>
      {/each}
    </ul>
  </nav>
  <nav class="cv-paper cv-elevation-1 mt-4" aria-label={t("storyReader.classic.selector.grids")}>
    <ul class="cv-list" role="list">
      <li>
        <a class="cv-list-item-button" href={resolve("/(classic)/storyreader")}>
          <span class="cv-list-item-icon">
            <Icon icon="mdi:text-box-outline" class="size-6" aria-hidden="true" />
          </span>
          <span class="cv-list-item-text">{t("storyReader.modes.textOnly.title")}</span>
          <Icon icon="mdi:chevron-right" class="size-5 opacity-60" aria-hidden="true" />
        </a>
      </li>
      <li>
        <a class="cv-list-item-button" href={resolve("/(classic)/storyreader-live2d")}>
          <span class="cv-list-item-icon">
            <Icon icon="mdi:drama-masks" class="size-6" aria-hidden="true" />
          </span>
          <span class="cv-list-item-text">{t("storyReader.modes.live2dPlayer.title")}</span>
          <Icon icon="mdi:chevron-right" class="size-5 opacity-60" aria-hidden="true" />
        </a>
      </li>
    </ul>
  </nav>
</ClassicPage>
