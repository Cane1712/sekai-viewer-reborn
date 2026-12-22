<script lang="ts">
  // The supporter badge (DESIGN.md › My support): a crystal with a heart, in its level's color.
  import { useText } from "#lib/i18n/context.js";
  import type { SupporterLevel } from "./entitlements.js";

  let {
    level,
    size = 18,
    decorative = false
  }: { level: SupporterLevel; size?: number; decorative?: boolean } = $props();
  const text = useText();
</script>

<svg
  viewBox="0 0 24 24"
  width={size}
  height={size}
  class="shrink-0"
  style:color={`var(--supporter-${level})`}
  role={decorative ? undefined : "img"}
  aria-hidden={decorative}
  aria-label={decorative ? undefined : text().f("support.badge", { level })}
>
  <path fill="currentColor" d="M12 0 22 6v12l-10 6L2 18V6z" />
  <path class="fill-surf" opacity=".22" d="M12 0 22 6l-10 6L2 6z" />
  <path
    class="fill-surf"
    d="M12 18.6l-1-.9c-3.4-3.1-5.6-5.1-5.6-7.6 0-2 1.6-3.6 3.6-3.6 1.2 0 2.3.6 3 1.4.7-.8 1.8-1.4 3-1.4 2 0 3.6 1.6 3.6 3.6 0 2.5-2.2 4.5-5.6 7.6z"
  />
</svg>
