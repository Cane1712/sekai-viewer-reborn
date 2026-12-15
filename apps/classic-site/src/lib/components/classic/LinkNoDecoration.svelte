<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAnchorAttributes } from "svelte/elements";

  type Props = HTMLAnchorAttributes & {
    href: string;
    hover?: boolean;
    children: Snippet;
  };

  let { href, hover = true, class: className = "", children, ...rest }: Props = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
<a {href} class={["cv-link-plain", hover && "hover:underline", className]} {...rest}
  >{@render children()}</a
>
