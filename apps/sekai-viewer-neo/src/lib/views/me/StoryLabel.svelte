<script lang="ts">
  // A saved story's name: the title the reader recorded, else its kind and numbers.
  import { useText } from "#lib/i18n/context.js";
  import { storyParts } from "./me-data.js";

  let { key, title }: { key: string; title?: string } = $props();
  const text = useText();

  const kinds: Record<string, { labelKey: string }> = {
    event: { labelKey: "me.story.event" },
    card: { labelKey: "me.story.card" },
    unit: { labelKey: "me.story.unit" },
    character: { labelKey: "me.story.character" },
    special: { labelKey: "me.story.special" }
  };

  const label = $derived.by(() => {
    if (title) return title;
    const { kind, parts } = storyParts(key);
    if (kind === "event" && parts.length === 2) {
      return text().f("me.story.eventEpisode", { event: parts[0], episode: parts[1] });
    }
    return [text().t(kinds[kind]?.labelKey ?? "me.story.other"), ...parts].join(" · ");
  });
</script>

{label}
