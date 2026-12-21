<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import Kbd from "./Kbd.svelte";
  import Switch from "./Switch.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { searchChord, shortcutList } from "#lib/keyboard/shortcuts.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";

  const text = useText();
  const isApple =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const isEntryKey = (keys: readonly string[] | "search-chord"): boolean =>
    keys !== "search-chord" && /^[0-9]$/.test(keys[0] ?? "");
  const list = $derived(
    shortcutList.filter((shortcut) => prefs.current.shortcuts || !shortcut.single)
  );
</script>

<div class="flex flex-col gap-4 px-4 pt-4 pb-8">
  <RowList as="dl">
    {#each list as shortcut, index (index)}
      <div class="flex min-h-11 items-center justify-between gap-3 bg-surf px-3">
        <dt class="text-sm">
          {isEntryKey(shortcut.keys)
            ? text().f("shortcuts.goTo", { place: text().t(shortcut.labelKey) })
            : text().t(shortcut.labelKey)}
        </dt>
        <dd>
          <Kbd keys={shortcut.keys === "search-chord" ? searchChord(isApple) : shortcut.keys} />
        </dd>
      </div>
    {/each}
  </RowList>
  <div class="border border-line">
    <Switch
      label={text().t("settings.shortcuts")}
      checked={prefs.current.shortcuts}
      onchange={(checked) => prefs.set("shortcuts", checked)}
    />
  </div>
  <p class="text-xs text-muted">{text().t("shortcuts.tabHint")}</p>
</div>
