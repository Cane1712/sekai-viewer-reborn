<!-- The shared settings are saved where Reborn reads them too; the content translation mode and
     the LLM settings stay in this browser. -->
<script lang="ts">
  import "#classic/icons/routes/settings.js";
  import Icon from "@iconify/svelte";
  import { onMount } from "svelte";
  import { Autocomplete, RadioGroup, Switch } from "@platform/ui-classic";
  import {
    dateFormatPreferences,
    formatDateFormatSample,
    timeFormatPreferences,
    type DateFormatPreference,
    type TimeFormatPreference
  } from "@platform/ui-shell/date-time-format";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { createPageTitle } from "#content/lib/page-title.js";
  import ListModeToggle from "#classic/components/classic/ListModeToggle.svelte";
  import LlmSettingsSection from "#classic/components/settings/LlmSettingsSection.svelte";
  import { CONTENT_TRANS_MODES, type ContentTransMode } from "#classic/content-translation.js";
  import {
    currentContentTransMode,
    saveContentTransMode
  } from "#classic/content-translation.svelte.js";
  import { classicLocaleNames, isClassicLocale } from "#classic/i18n/locales.js";
  import { offeredClassicLocales } from "#classic/i18n/messages.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { markRegionChanged } from "#classic/region-switch.js";
  import { getClassicSettings, type ThemeMode } from "#classic/settings/classic-settings.svelte.js";
  import { orderLanguageOptions, suggestedLanguages } from "./suggested-languages";

  const text = getClassicText();
  const t = $derived(text.t);
  const settings = getClassicSettings();

  const regions: readonly SupportedRegion[] = ["jp", "tw", "en", "kr", "cn"];
  const themeModes = $derived<{ value: ThemeMode; icon: string; label: string }[]>([
    { value: "dark", icon: "mdi:brightness-4", label: t("shared.theme.dark") },
    { value: "light", icon: "mdi:brightness-7", label: t("shared.theme.light") },
    { value: "auto", icon: "mdi:brightness-auto", label: t("shared.theme.auto") }
  ]);
  // The time and date formats are shared with every site.
  const timeFormatLabels: Record<TimeFormatPreference, string> = {
    auto: "shared.settings.formatAuto",
    "12": "shared.settings.hour12",
    "24": "shared.settings.hour24"
  };
  const timeFormatOptions = $derived(
    timeFormatPreferences.map((value) => ({ value, label: t(timeFormatLabels[value]) }))
  );
  const dateFormatOptions = $derived(
    dateFormatPreferences.map((value: DateFormatPreference) => ({
      value,
      label:
        value === "auto"
          ? `${t("shared.settings.formatAuto")} (${formatDateFormatSample(value, text.locale)})`
          : formatDateFormatSample(value, text.locale)
    }))
  );
  const contentTransOptions = $derived(
    CONTENT_TRANS_MODES.map((mode: ContentTransMode) => ({
      value: mode,
      label: t(`settings.contentTranslationMode.${mode}`)
    }))
  );
  // Each language is listed in its own name, never translated. The browser's preferred
  // languages come first and as quick chips; they are known only after mount, so the server
  // render keeps the fixed order.
  let browserLanguages = $state<readonly string[]>([]);
  onMount(() => {
    browserLanguages = navigator.languages?.length ? navigator.languages : [navigator.language];
  });
  const suggested = $derived(
    suggestedLanguages(browserLanguages, settings.uiLocale, offeredClassicLocales)
  );
  const languageOptions = $derived(
    orderLanguageOptions(
      offeredClassicLocales.map((locale) => ({ value: locale, label: classicLocaleNames[locale] })),
      suggested
    )
  );
  // The getting-started tour is loaded when first opened.
  let guideOpen = $state(false);
  let guideRequested = $state(false);
  const openGuide = (): void => {
    guideRequested = true;
    guideOpen = true;
  };
</script>

<svelte:head>
  <title>{createPageTitle(t("shared.settings.title"))}</title>
</svelte:head>

<h1 class="cv-page-header">{t("shared.settings.title")}</h1>
<br />
<div class="flex flex-col">
  <RadioGroup
    class="my-[1%]"
    label={t("settings.serverRegion")}
    name="settings-region"
    options={regions.map((region) => ({ value: region, label: t(`settings.region.${region}`) }))}
    value={settings.preferredRegion}
    onchange={(region) => {
      settings.setPreferredRegion(region);
      // Going back takes the visitor to the page they came from, in the new region.
      markRegionChanged(region);
    }}
  />
  <fieldset class="cv-form-control my-[1%]">
    <legend class="cv-form-label mb-2">{t("settings.language")}</legend>
    <Autocomplete
      class="w-full max-w-xs"
      size="small"
      label={t("settings.language")}
      hideLabel
      value={settings.uiLocale}
      options={languageOptions}
      noOptionsText={t("settings.languageNoOptions")}
      clearLabel={t("shared.action.clear")}
      openLabel={t("settings.languageOpen")}
      closeLabel={t("shared.action.close")}
      onchange={(locale) => {
        if (locale && isClassicLocale(locale)) void settings.setUiLocale(locale);
      }}
    />
    {#if suggested.length > 0}
      <div
        class="mt-2 flex flex-wrap items-center gap-2"
        role="group"
        aria-label={t("shared.settings.suggestedLanguages")}
      >
        <span class="cv-caption cv-text-secondary">{t("shared.settings.suggestedLanguages")}</span>
        {#each suggested as locale (locale)}
          <button
            type="button"
            class="cv-chip cv-chip--small cv-chip--clickable cv-chip--outlined"
            lang={locale}
            onclick={() => void settings.setUiLocale(locale)}
            ><span class="cv-chip__label">{classicLocaleNames[locale]}</span></button
          >
        {/each}
      </div>
    {/if}
  </fieldset>
  <RadioGroup
    class="my-[1%]"
    label={t("settings.brightnessMode")}
    name="settings-theme"
    options={themeModes}
    value={settings.themeMode}
    onchange={(mode) => settings.setThemeMode(mode)}
  >
    {#snippet optionLabel(option)}
      <Icon
        icon={themeModes.find((mode) => mode.value === option.value)?.icon ?? ""}
        class="size-6"
        aria-hidden="true"
      />
      <span>{option.label}</span>
    {/snippet}
  </RadioGroup>
  <RadioGroup
    class="my-[1%]"
    label={t("settings.contentTranslationMode.title")}
    name="settings-content-trans-mode"
    options={contentTransOptions}
    value={currentContentTransMode()}
    onchange={(mode) => saveContentTransMode(mode)}
  />
  <RadioGroup
    class="my-[1%]"
    label={t("shared.settings.timeFormat")}
    name="settings-time-format"
    options={timeFormatOptions}
    value={settings.dateTimeFormat.timeFormat}
    onchange={(value) => settings.setTimeFormat(value)}
  />
  <RadioGroup
    class="my-[1%]"
    label={t("shared.settings.dateFormat")}
    name="settings-date-format"
    options={dateFormatOptions}
    value={settings.dateTimeFormat.dateFormat}
    onchange={(value) => settings.setDateFormat(value)}
  />
</div>
<br />

<h2 class="cv-page-header">{t("settings.miscs")}</h2>
<div class="flex flex-col">
  <fieldset class="cv-form-control my-[1%]">
    <legend class="cv-form-label">{t("spoilerContent")}</legend>
    <Switch
      label={t("settings.show")}
      checked={settings.contentDisplay.showSpoilerContent}
      onchange={(checked) => settings.setContentDisplay({ showSpoilerContent: checked })}
    />
  </fieldset>
  <fieldset class="cv-form-control my-[1%]">
    <legend class="cv-form-label">{t("settings.spoilerMosaicked")}</legend>
    <Switch
      label={t("settings.show")}
      checked={settings.contentDisplay.mosaickedSpoilerContent}
      onchange={(checked) => settings.setContentDisplay({ mosaickedSpoilerContent: checked })}
    />
  </fieldset>
  <fieldset class="cv-form-control my-[1%]">
    <legend class="cv-form-label">{t("settings.lowMotionMode")}</legend>
    <Switch
      label={t("settings.enable")}
      checked={settings.contentDisplay.lowMotionMode}
      onchange={(checked) => settings.setContentDisplay({ lowMotionMode: checked })}
    />
  </fieldset>
  <fieldset class="cv-form-control my-[1%]">
    <legend class="cv-form-label">{t("settings.ongoingFirst")}</legend>
    <Switch
      label={t("settings.enable")}
      checked={settings.contentDisplay.ongoingFirst}
      onchange={(checked) => settings.setContentDisplay({ ongoingFirst: checked })}
    />
  </fieldset>
  <fieldset class="cv-form-control my-[1%]">
    <legend class="cv-form-label mb-2">{t("classic.listMode")}</legend>
    <ListModeToggle
      labels={{
        caption: t("classic.listMode"),
        infinite: t("classic.listMode.infinite"),
        pages: t("classic.listMode.pages")
      }}
    />
  </fieldset>
  <fieldset class="cv-form-control my-[1%]">
    <legend class="cv-form-label mb-2">{t("settings.guide")}</legend>
    <div>
      <button type="button" class="cv-button cv-button--outlined" onclick={openGuide}>
        {t("settings.openOnboarding")}
      </button>
    </div>
  </fieldset>
</div>

<LlmSettingsSection {t} region={settings.preferredRegion} />

{#if guideRequested}
  {#await import("#classic/components/classic/SiteGuideDialog.svelte") then { default: SiteGuideDialog }}
    <SiteGuideDialog bind:open={guideOpen} {t} />
  {/await}
{/if}
