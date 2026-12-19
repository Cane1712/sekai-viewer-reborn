<script lang="ts">
  // Settings › Spoilers (the one switch, `showUnreleased`, off by default): a JP page (a card, an event, a song, their
  // stories) opened while another server is chosen folds until tapped when that server does not
  // have it yet. The check runs in the browser only (`/api/available/…`); while it runs, the
  // content stays folded.
  import type { Snippet } from "svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { checksJpFirst, isJpFirst, jpFirstTarget } from "#lib/spoilers.js";

  let { pathname, children }: { pathname: string; children: Snippet } = $props();
  const text = useText();

  const target = $derived(jpFirstTarget(pathname));
  const region = $derived(prefs.current.region);
  const checks = $derived(checksJpFirst(target, region, !prefs.current.showUnreleased));

  /** The chosen server's release time of what this page shows; undefined while checking. */
  let result = $state<{ key: string; at: number | null; failed: boolean } | undefined>();
  let shownFor = $state<string | null>(null);
  const key = $derived(target ? `${region}/${target.kind}/${target.id}` : "");

  $effect(() => {
    if (!checks || !target) return;
    const current = key;
    let live = true;
    fetch(`/api/available/${current}`, { headers: { accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        const body = (await response.json()) as { at: number | null };
        if (live) result = { key: current, at: body.at, failed: false };
      })
      .catch(() => {
        // Unknown: show the page rather than hide it for good.
        if (live) result = { key: current, at: null, failed: true };
      });
    return () => {
      live = false;
    };
  });

  const checked = $derived(result?.key === key ? result : undefined);
  const folded = $derived(
    checks &&
      shownFor !== key &&
      (checked === undefined || (!checked.failed && isJpFirst(checked.at, Date.now())))
  );
</script>

{#if !folded}
  {@render children()}
{:else if checked === undefined}
  <div class="flex flex-col gap-3 p-4" aria-busy="true">
    <div class="lanes h-36 animate-pulse border border-line bg-bg"></div>
  </div>
{:else}
  <div class="p-4 lg:p-6">
    <section
      class="lanes flex flex-col items-start gap-2 border border-line bg-surf px-4 py-5"
      aria-labelledby="jp-first-title"
    >
      <span class="border border-line2 px-1.5 font-mono text-xs text-muted">JP</span>
      <h2 id="jp-first-title" class="text-base font-black">{text().t("spoilers.jpFirst.title")}</h2>
      <p class="text-sm text-muted">
        {checked.at === null
          ? text().f("spoilers.jpFirst.notYet", { server: region.toUpperCase() })
          : text().f("spoilers.jpFirst.dated", {
              server: region.toUpperCase(),
              date: formatDate(checked.at, text().locale)
            })}
      </p>
      <button
        type="button"
        class="chamfer press mt-1 min-h-11 bg-brand px-4 text-sm font-bold text-brand-fg"
        use:hit
        onclick={() => (shownFor = key)}>{text().t("spoilers.jpFirst.show")}</button
      >
    </section>
  </div>
{/if}
