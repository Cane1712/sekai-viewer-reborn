<script lang="ts">
  import SheetBody from "#lib/components/content/SheetBody.svelte";
  // Me › My oshi › Add: the 26 characters by unit; a tap adds a character to the oshi or takes it
  // out, saved on this device at once. The visitor stays on Me.
  import Button from "#lib/components/content/Button.svelte";
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { closeTopLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import CharacterPicker from "../characters/CharacterPicker.svelte";

  const text = useText();
</script>

<SheetBody>
  <CharacterPicker
    selected={local.data.oshi}
    ontoggle={local.toggleOshi}
    size={52}
    label={text().t("me.oshi.title")}
  />
  <div class="min-h-6" role="status">
    <CharacterList ids={local.data.oshi} size={24} />
  </div>
  <Button variant="primary" size="lg" class="self-start" onclick={closeTopLayer}
    >{text().t("me.oshi.done")}</Button
  >
</SheetBody>
