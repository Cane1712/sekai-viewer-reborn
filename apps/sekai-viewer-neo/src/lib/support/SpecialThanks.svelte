<script lang="ts">
  // Special thanks (DESIGN.md › Support): the top level's people, framed on /support and Now (there
  // a tap anywhere on the block leads to /support), a panel in Settings' Support card. Without any, nothing.
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { TOP_LEVEL, type Supporter } from "#lib/supporters.js";
  import { siteIcons } from "./site-icons.js";
  import { siteName } from "./site-name.js";
  import SupporterAvatar from "./SupporterAvatar.svelte";
  import SupporterBadge from "./SupporterBadge.svelte";
  import SupporterName from "./SupporterName.svelte";

  let { place, people }: { place: "support" | "now" | "settings"; people: readonly Supporter[] } =
    $props();
  const text = useText();
  let link = $state<HTMLAnchorElement>();

  const frame = "lanes flex flex-col border-2 border-(--supporter-4) bg-surf text-fg";
  const looks = {
    support: {
      block: [frame, "gap-4.5 p-4 lg:px-6 lg:pt-5 lg:pb-6"],
      title: "text-xl leading-[1.3]",
      badge: 26,
      one: { avatar: "size-22", name: "gap-5 text-[22px]", icon: 16 },
      list: "grid grid-cols-3 gap-x-3 gap-y-5 pt-1 lg:grid-cols-5",
      tile: "",
      avatar: "size-18",
      name: "text-sm",
      mark: { disc: "size-6", icon: 15 }
    },
    now: {
      block: [frame, "relative gap-3 px-3.5 pt-3 pb-3.5 hover:text-hi lg:px-5 lg:pt-3.5 lg:pb-4"],
      title: "text-[15px]",
      badge: 21,
      one: { avatar: "size-13", name: "gap-4 text-[17px]", icon: 16 },
      list: "no-scrollbar -mr-3.5 flex max-lg:relative max-lg:z-20 gap-2.5 overflow-x-auto pt-1 pr-3.5 pb-1 pl-0.5 lg:mr-0 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(84px,1fr))] lg:gap-y-4 lg:overflow-visible lg:pr-0",
      tile: "w-19 shrink-0 lg:w-auto",
      avatar: "size-12 lg:size-14",
      name: "text-xs",
      mark: { disc: "size-5", icon: 11 }
    }
  } as const;
</script>

{#snippet heading(size: string, badge: number)}
  <div class="flex items-center gap-2">
    <SupporterBadge level={TOP_LEVEL} size={badge} decorative />
    <svelte:element
      this={place === "support" ? "h4" : "h3"}
      class={["min-w-0 flex-1 font-black", size]}
    >
      {#if place === "now"}
        <!-- Stretched over the block, except the row that scrolls sideways on phones. -->
        <a
          bind:this={link}
          href="/support"
          class="after:absolute after:inset-0 after:z-10 after:content-['']"
          >{text().t("support.thanks")}</a
        >
      {:else}{text().t("support.thanks")}{/if}
    </svelte:element>
    {#if place === "now"}<span class="text-muted" aria-hidden="true">›</span>{/if}
  </div>
{/snippet}

{#if people.length > 0}
  {#if place === "settings"}
    <div class="flex basis-full flex-col gap-2.5 bg-surf p-3 text-fg">
      {@render heading("text-sm", 20)}
      <ul class="flex flex-wrap gap-x-4 gap-y-2.5">
        {#each people as person, index (index)}
          <li class="flex min-w-0 items-center gap-2 text-[13px] font-extrabold">
            <SupporterAvatar avatar={person.avatar} level={person.level} class="size-7" />
            <SupporterName {person} />
          </li>
        {/each}
      </ul>
    </div>
  {:else}
    {@const look = looks[place]}
    <div class={look.block}>
      {@render heading(look.title, look.badge)}
      {#if people.length === 1}
        <ul class="p-1">
          <li class={["flex items-center leading-tight font-black", look.one.name]}>
            <SupporterAvatar
              avatar={people[0].avatar}
              level={people[0].level}
              class={look.one.avatar}
              ring
            />
            <SupporterName person={people[0]} size={look.one.icon} />
          </li>
        </ul>
      {:else}
        <!-- A tap on the row follows the link too; the keyboard has the link itself. -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <ul class={look.list} onclick={() => link?.click()}>
          {#each people as person, index (index)}
            <li
              class={["relative flex min-w-0 flex-col items-center gap-2.5 text-center", look.tile]}
            >
              <span class="relative">
                <SupporterAvatar
                  avatar={person.avatar}
                  level={person.level}
                  class={look.avatar}
                  ring
                />
                <span class="absolute -right-2 -bottom-1 flex gap-0.5">
                  {#each person.sites as site (site)}
                    <span
                      class={[
                        "grid place-items-center rounded-full bg-surf text-fg shadow-[0_0_0_1px_var(--line2)]",
                        look.mark.disc
                      ]}><Icon icon={siteIcons[site]} size={look.mark.icon} /></span
                    >
                  {/each}
                </span>
              </span>
              <span class={["line-clamp-2 max-w-full font-extrabold wrap-anywhere", look.name]}
                >{person.name}<span class="sr-only">
                  ({person.sites.map((site) => siteName(site, text())).join(", ")})</span
                ></span
              >
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
{/if}
