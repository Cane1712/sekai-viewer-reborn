<script lang="ts">
  // The admin page (DESIGN.md › Admin): the same for everyone, sekai-api checks who asks.
  import { useText } from "#lib/i18n/context.js";
  import AdminView from "#lib/views/admin/AdminView.svelte";

  const text = useText();
</script>

<svelte:head>
  <title>{text().f("page.title", { page: text().t("admin.title") })}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<AdminView />
