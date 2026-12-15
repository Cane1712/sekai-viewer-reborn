<!-- Contributor names are kept as written. -->
<script lang="ts">
  import "#classic/icons/routes/about.js";
  import Icon from "@iconify/svelte";
  import { createPageTitle } from "#content/lib/page-title.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);

  const contributors: { name: string; href?: string }[] = [
    { name: "Burrito", href: "https://github.com/NonSpicyBurrito" },
    { name: "iSwanGit (EleMas*)", href: "https://github.com/iSwanGit" },
    { name: "Build774", href: "https://github.com/Build774" },
    { name: "xfl03", href: "https://github.com/xfl03" },
    { name: "vvvvv" }
  ];
  const translators: string[] = [
    "简：Stargazing Koishi, Nightwheel, MoeDev, hodubidu3095, sgkoishi, Shui",
    "繁：Natsuzawa, ch ko, tofutofuo, Fryer, ayjchen, yumisky0226",
    "日：Passion, Cee, k0tayan, Natsuzawa, Build774, あいうえお菓子, ikareo, Karuta, MoeDev, watatomo, yumisky0236, aceticke, Harlia, おにぶるお, 夢見ねこ",
    "한：hodubidu3095, omitooshi, EleMas39, PJSEKAI, 아점, 쿠인/いずく, ioeyeong842, Sn_Kinos, kemono, switchP, A Kim",
    "Pt-BR: Kuyaterai, LariBee, ayunjapan",
    "русский: Spyrohat, Yukina Minato, massu_u, kanonchan, Sudi_Avsky",
    "Es: ruiemu, maravillas, Jackiore, Mochitachi70, Nachuki, NeoKM, ReiZenKai, Tlayoli, Vlxx, fivian_clark, kevinthojedat",
    "It: SeaPu, RayFirefist, Kyon86, MattiVocaloidLover, Aki06",
    "Pl: sousie, Wheatley, Kimochi, Kimoyo",
    "En: watatomo, Wandering Spirit",
    "Fr: Yasito, ManyBees, しょうゆ",
    "Ind: Rizkiawan (Fueeru), CrystL, Muko Mitsune",
    "ไทย: Revelz, Hydden, Opal_, Shibalnwzaa007, XrossfireX, fumikatu.yusa",
    "Ms: mnh48, sayako",
    "Ca: use, AidenM12"
  ];
  const upstreams = $derived([
    {
      key: "classic",
      label: t("about.classicSource"),
      repo: "Sekai-World/sekai-viewer",
      license: "GPL-3.0",
      licenseHref: "https://github.com/Sekai-World/sekai-viewer/blob/HEAD/LICENSE"
    },
    {
      key: "reborn",
      label: t("about.rebornSource"),
      repo: "Sekai-World/sekai-viewer-reborn",
      license: "MIT",
      licenseHref: "https://github.com/Sekai-World/sekai-viewer-reborn/blob/HEAD/LICENSE"
    }
  ]);
</script>

<svelte:head>
  <title>{createPageTitle(t("about.title"))}</title>
</svelte:head>

{#snippet infoIcon()}
  <span class="cv-alert__icon"><Icon icon="mdi:information-outline" aria-hidden="true" /></span>
{/snippet}

<h1 class="cv-page-header">{t("about.title")}</h1>
<div class="cv-container cv-container--lg">
  <section class="cv-alert cv-alert--info my-4" aria-labelledby="about-this-site">
    {@render infoIcon()}
    <div class="cv-alert__message">
      <h2 id="about-this-site" class="cv-alert__title">{t("about.thisSite")}</h2>
      <p>{t("about.thisSiteDescription")}</p>
      <ul class="list-disc ps-10">
        {#each upstreams as upstream (upstream.key)}
          <li>
            {upstream.label}:
            <a
              class="cv-link cv-link--primary inline-flex items-center gap-0.5"
              href={`https://github.com/${upstream.repo}`}
              target="_blank"
              rel="noopener noreferrer"
              ><Icon icon="mdi:github" class="size-[1em]" aria-hidden="true" />{upstream.repo}</a
            >
            (<a
              class="cv-link cv-link--primary"
              href={upstream.licenseHref}
              target="_blank"
              rel="noopener noreferrer">{tf("about.license", { license: upstream.license })}</a
            >)
          </li>
        {/each}
      </ul>
    </div>
  </section>

  <section class="cv-alert cv-alert--info my-4" aria-labelledby="about-me">
    {@render infoIcon()}
    <div class="cv-alert__message">
      <h2 id="about-me" class="cv-alert__title">{t("about.aboutMe")}</h2>
      <ul class="list-disc ps-10">
        <li>
          <a
            class="cv-link cv-link--primary"
            href="https://blog.dnaroma.eu/"
            target="_blank"
            rel="noopener noreferrer">Blog</a
          >
        </li>
        <li>
          <a
            class="cv-link cv-link--primary inline-flex items-center gap-0.5"
            href="https://www.github.com/dnaroma"
            target="_blank"
            rel="noopener noreferrer"
            ><Icon icon="mdi:github" class="size-[1em]" aria-hidden="true" />GitHub</a
          >
        </li>
      </ul>
    </div>
  </section>

  <section class="cv-alert cv-alert--info my-4" aria-labelledby="about-contributors">
    {@render infoIcon()}
    <div class="cv-alert__message">
      <h2 id="about-contributors" class="cv-alert__title">{t("about.contributors")}</h2>
      <p class="cv-body1">{t("about.missingHint")}</p>
      <ul class="list-disc ps-10">
        {#each contributors as contributor (contributor.name)}
          <li>
            {#if contributor.href}
              <a
                class="cv-link cv-link--primary inline-flex items-center gap-0.5"
                href={contributor.href}
                target="_blank"
                rel="noopener noreferrer"
                ><Icon
                  icon="mdi:github"
                  class="size-[1em]"
                  aria-hidden="true"
                />{contributor.name}</a
              >
            {:else}
              <span class="inline-flex items-center gap-0.5"
                ><Icon
                  icon="mdi:github"
                  class="size-[1em]"
                  aria-hidden="true"
                />{contributor.name}</span
              >
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  </section>

  <section class="cv-alert cv-alert--info my-4" aria-labelledby="about-translators">
    {@render infoIcon()}
    <div class="cv-alert__message">
      <h2 id="about-translators" class="cv-alert__title">{t("about.translators")}</h2>
      <p class="cv-body1">{t("about.missingHint")}</p>
      <ul class="list-disc ps-10">
        {#each translators as line (line)}
          <li>{line}</li>
        {/each}
      </ul>
    </div>
  </section>
</div>
