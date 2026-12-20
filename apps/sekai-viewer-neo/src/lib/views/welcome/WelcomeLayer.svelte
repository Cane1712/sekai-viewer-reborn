<script lang="ts">
  // The first visit's welcome sheet (DESIGN.md › Settings): Your servers, the interface
  // language and the oshi, one step at a time, each saved at once. Skip or × leaves the rest as
  // it is; Your servers already holds the server in use.
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import { supportedUiLocales, uiLocaleNameByCode } from "#lib/i18n/config.js";
  import { useText } from "#lib/i18n/context.js";
  import { switchUiLocale, uiLocaleState } from "#lib/i18n/ui-locale.svelte.js";
  import { closeTopLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import { playedRegionsFor, regions } from "#lib/prefs/prefs.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { setRegion, togglePlayed } from "#lib/prefs/region.js";
  import CharacterPicker from "../characters/CharacterPicker.svelte";

  const text = useText();
  const steps = ["servers", "language", "oshi"] as const;
  const titles = {
    servers: "layer.servers",
    language: "shared.settings.interfaceLanguage",
    oshi: "me.oshi.title"
  } as const;
  let step = $state(0);
  const current = $derived(steps[step] ?? "servers");
  const played = $derived(playedRegionsFor(prefs.current));
  const last = $derived(step === steps.length - 1);

  const next = (): void => {
    // The server in use is one the visitor plays.
    if (current === "servers" && !played.includes(prefs.current.region) && played[0]) {
      setRegion(played[0]);
    }
    if (last) closeTopLayer();
    else step += 1;
  };
</script>

<div data-reveal class="flex flex-col gap-4 p-4 pb-8 lg:p-5">
  <div class="flex items-baseline gap-2">
    <span class="font-mono text-xs text-muted">{step + 1}/{steps.length}</span>
    <h3 id="welcome-step" class="text-[15px] font-black">{text().t(titles[current])}</h3>
  </div>

  {#if current === "servers"}
    <div class="flex flex-wrap gap-2" role="group" aria-labelledby="welcome-step">
      {#each regions as region (region)}
        <Chip
          pressed={played.includes(region)}
          onclick={() => togglePlayed(region)}
          class="font-mono">{region.toUpperCase()}</Chip
        >
      {/each}
    </div>
    <p class="text-sm text-muted">{text().t("me.servers.note")}</p>
  {:else if current === "language"}
    <Segmented
      label={text().t("shared.settings.interfaceLanguage")}
      options={supportedUiLocales.map((locale) => ({
        value: locale,
        label: uiLocaleNameByCode[locale],
        lang: locale
      }))}
      value={uiLocaleState.current}
      onchange={(value) => void switchUiLocale(value)}
    />
  {:else}
    <CharacterPicker
      selected={local.data.oshi}
      ontoggle={local.toggleOshi}
      size={52}
      label={text().t("me.oshi.title")}
    />
    <div class="min-h-6" role="status">
      <CharacterList ids={local.data.oshi} size={24} />
    </div>
  {/if}

  <div class="flex flex-wrap items-center gap-2">
    {#if step > 0}
      <button
        type="button"
        class="chamfer press min-h-11 bg-surf px-5 text-sm font-bold text-fg ring-1 ring-line2 ring-inset hover:text-hi"
        use:hit
        onclick={() => (step -= 1)}>{text().t("welcome.back")}</button
      >
    {/if}
    <button
      type="button"
      class="chamfer press min-h-11 bg-brand px-5 text-sm font-black text-brand-fg"
      use:hit
      onclick={next}>{text().t(last ? "me.oshi.done" : "welcome.next")}</button
    >
    {#if !last}
      <button
        type="button"
        class="ml-auto min-h-11 px-2 text-sm font-bold text-muted hover:text-hi"
        onclick={closeTopLayer}>{text().t("welcome.skip")}</button
      >
    {/if}
  </div>
</div>
