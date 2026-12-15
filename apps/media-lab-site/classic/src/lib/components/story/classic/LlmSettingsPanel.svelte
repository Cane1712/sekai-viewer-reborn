<!-- Values live in this browser's localStorage, in the object the content site's Settings page
     edits; the reader sends the API key only to the endpoint entered here. -->
<script lang="ts">
  import { Accordion, RadioGroup, Switch, TextField } from "@platform/ui-classic";
  import { isApiKeyEndpointSettingValid } from "@platform/ui-classic/llm-endpoint";
  import { onMount } from "svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import {
    defaultLlmTranslationSettings,
    getDefaultEndpointForProvider,
    getDefaultModelForProvider,
    PROVIDER_LABELS,
    readLlmTranslationSettings,
    TRANSLATION_PROVIDERS,
    writeLlmTranslationSettings,
    type LlmProviderConfig,
    type LlmTranslationSettings,
    type TranslationProvider
  } from "#classic/story/llm-settings.js";

  interface Props {
    /** Called after every saved change. */
    onchange?: (settings: LlmTranslationSettings) => void;
  }

  let { onchange }: Props = $props();

  const text = getClassicText();
  const t = $derived(text.t);

  let llm = $state<LlmTranslationSettings>(defaultLlmTranslationSettings());
  let loaded = $state(false);
  let providerExpanded = $state(false);
  let saveFailed = $state(false);

  onMount(() => {
    llm = readLlmTranslationSettings();
    loaded = true;
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === "settings") llm = readLlmTranslationSettings();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  });

  const update = (patch: Partial<LlmTranslationSettings>): void => {
    llm = { ...llm, ...patch };
    saveFailed = !writeLlmTranslationSettings(llm);
    onchange?.(llm);
  };
  const updateProvider = (patch: Partial<LlmProviderConfig>): void => {
    const provider = llm.llmTranslationProvider;
    update({
      llmConfigs: { ...llm.llmConfigs, [provider]: { ...llm.llmConfigs[provider], ...patch } }
    });
  };
  const inputValue = (event: Event): string =>
    (event.currentTarget as HTMLInputElement | HTMLTextAreaElement).value;

  const provider = $derived(llm.llmTranslationProvider);
  const config = $derived(llm.llmConfigs[provider]);
  const defaultModel = $derived(getDefaultModelForProvider(provider));
</script>

<section class="flex flex-col gap-4 p-2" data-llm-settings>
  <h2 class="cv-subtitle1 cv-bold">{t("settings.llm.title")}</h2>
  <p class="cv-body2 cv-text-secondary">{t("storyReader.classic.llm.note")}</p>
  {#if saveFailed}
    <div class="cv-alert cv-alert--error" role="alert">
      <div class="cv-alert__message">{t("storyReader.classic.llm.saveFailed")}</div>
    </div>
  {/if}
  <fieldset class="cv-form-control">
    <legend class="cv-form-label">{t("settings.llm.enable")}</legend>
    <Switch
      label={t("settings.llm.enableDescription")}
      checked={llm.enableLlmTranslation}
      disabled={!loaded}
      onchange={(checked) => update({ enableLlmTranslation: checked })}
    />
  </fieldset>

  {#if llm.enableLlmTranslation}
    <Accordion outlined bind:expanded={providerExpanded}>
      {#snippet summary()}
        <span class="flex min-w-0 flex-col text-left">
          <span class="cv-subtitle2 cv-bold">{t("settings.llm.provider")}</span>
          <span class="cv-body2 cv-text-secondary cv-no-wrap">
            {PROVIDER_LABELS[provider]} · {config.model || defaultModel}
          </span>
        </span>
      {/snippet}
      <div class="flex flex-col gap-4">
        <RadioGroup
          label={t("settings.llm.provider")}
          name="reader-llm-provider"
          options={TRANSLATION_PROVIDERS.map((value) => ({ value, label: PROVIDER_LABELS[value] }))}
          value={provider}
          onchange={(value) => update({ llmTranslationProvider: value as TranslationProvider })}
        />
        <TextField
          fullWidth
          label={t("settings.llm.model")}
          value={config.model}
          placeholder={defaultModel}
          helperText={t("settings.llm.modelDescription")}
          oninput={(event: Event) => updateProvider({ model: inputValue(event) })}
        />
        <TextField
          fullWidth
          type="password"
          autocomplete="off"
          label={t("settings.llm.apiKey")}
          value={config.apiKey}
          helperText={t("settings.llm.apiKeyDescription")}
          oninput={(event: Event) => updateProvider({ apiKey: inputValue(event) })}
        />
        <TextField
          fullWidth
          label={t("settings.llm.apiEndpoint")}
          value={config.endpoint}
          placeholder={getDefaultEndpointForProvider(provider, config.model)}
          helperText={t("settings.llm.apiEndpointDescription")}
          error={!isApiKeyEndpointSettingValid(config.endpoint)}
          oninput={(event: Event) => updateProvider({ endpoint: inputValue(event) })}
        />
      </div>
    </Accordion>

    <TextField
      fullWidth
      label={t("settings.llm.targetLanguage")}
      value={llm.targetLanguage}
      helperText={t("settings.llm.targetLanguageDescription")}
      oninput={(event: Event) => update({ targetLanguage: inputValue(event) })}
    />
    <TextField
      fullWidth
      rows={3}
      label={t("settings.llm.additionalSystemPrompt")}
      value={llm.additionalSystemPrompt}
      helperText={t("settings.llm.additionalSystemPromptDescription")}
      oninput={(event: Event) => update({ additionalSystemPrompt: inputValue(event) })}
    />
    <fieldset class="cv-form-control">
      <legend class="cv-form-label">{t("settings.llm.displayOptions")}</legend>
      <Switch
        label={t("settings.llm.displayOptionsDescription")}
        checked={llm.showOriginalText}
        onchange={(checked) => update({ showOriginalText: checked })}
      />
    </fieldset>
  {/if}
</section>
