<script lang="ts">
  // Me › My oshi › Add: the 26 characters by unit; a tap adds a character to the oshi or takes it
  // out, saved on this device at once. The visitor stays on Me.
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { closeTopLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import CharacterPicker from "../characters/CharacterPicker.svelte";

  const text = useText();
</script>

<div data-reveal class="flex flex-col gap-4 p-4 pb-8 lg:p-5">
  <CharacterPicker
    selected={local.data.oshi}
    ontoggle={local.toggleOshi}
    size={52}
    label={text().t("me.oshi.title")}
  />
  <div class="min-h-6" role="status">
    <CharacterList ids={local.data.oshi} size={24} />
  </div>
  <button
    type="button"
    class="chamfer press min-h-11 self-start bg-brand px-5 text-sm font-black text-brand-fg"
    use:hit
    onclick={closeTopLayer}>{text().t("me.oshi.done")}</button
  >
</div>
