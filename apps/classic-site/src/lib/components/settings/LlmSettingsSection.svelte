<!-- The LLM translation settings the Live2D story reader uses; the API key never leaves the
     browser from this page. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Accordion, RadioGroup, Switch, TextField } from "@platform/ui-classic";
  import { isApiKeyEndpointSettingValid } from "@platform/ui-classic/llm-endpoint";
  import { onMount } from "svelte";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import {
    defaultLlmSettings,
    getDefaultEndpointForProvider,
    getDefaultModelForProvider,
    PROVIDER_LABELS,
    readLlmSettings,
    TRANSLATION_PROVIDERS,
    writeLlmSettings,
    type LlmProviderConfig,
    type LlmSettings,
    type TranslationProvider
  } from "#classic/settings/llm-settings.js";

  type Props = {
    t: (key: string) => string;
    region: SupportedRegion;
  };

  let { t, region }: Props = $props();

  let llm = $state<LlmSettings>(defaultLlmSettings());
  let loaded = $state(false);
  let providerExpanded = $state(false);
  let graphOpen = $state(false);
  let graphRequested = $state(false);

  onMount(() => {
    llm = readLlmSettings();
    loaded = true;
  });

  const update = (patch: Partial<LlmSettings>): void => {
    llm = { ...llm, ...patch };
    writeLlmSettings(llm);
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

<br />
<h2 class="cv-page-header">{t("settings.llm.title")}</h2>
<div class="flex flex-col gap-4">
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
          name="settings-llm-provider"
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

    {#if region === "jp"}
      <div class="cv-paper cv-paper--outlined flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <Icon
          icon="mdi:graph-outline"
          width="24"
          height="24"
          class="cv-color-primary"
          aria-hidden="true"
        />
        <div class="min-w-0 flex-1">
          <div class="cv-subtitle2 cv-bold">{t("settings.graphRag.title")}</div>
          <div class="cv-body2 cv-text-secondary">{t("settings.graphRag.description")}</div>
        </div>
        <button
          type="button"
          class="cv-button cv-button--outlined cv-button--small shrink-0"
          onclick={() => {
            graphRequested = true;
            graphOpen = true;
          }}
        >
          {t("settings.graphRag.manage")}
        </button>
      </div>
    {/if}
  {/if}
</div>

{#if graphRequested}
  {#await import("./GraphRagSettingsDialog.svelte") then { default: GraphRagSettingsDialog }}
    <GraphRagSettingsDialog bind:open={graphOpen} {t} settings={llm} onchange={update} />
  {/await}
{/if}
