import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { defineConfig } from "vitest/config";
import { createSvelteKitEnvironmentAliases } from "../../test/vitest-env-aliases.mjs";

export default defineConfig({
  plugins: [
    svelte({
      prebundleSvelteLibraries: false
    }),
    svelteTesting()
  ],
  resolve: {
    alias: [
      { find: /^node:module$/, replacement: "module" },
      {
        find: "$app/paths",
        replacement: new URL("./src/lib/test/app-paths.ts", import.meta.url).pathname
      },
      {
        find: "$app/navigation",
        replacement: new URL("./src/lib/test/app-navigation.ts", import.meta.url).pathname
      },
      {
        find: "$app/state",
        replacement: new URL("./src/lib/test/app-state.ts", import.meta.url).pathname
      },
      ...createSvelteKitEnvironmentAliases(import.meta.url, { includeAppEnvironment: true }),
      {
        find: "#lib",
        replacement: new URL("./src/lib", import.meta.url).pathname
      }
    ],
    conditions: ["browser", "node", "module-sync"]
  },
  ssr: {
    noExternal: [
      "svelte",
      /^svelte\//,
      "@iconify/svelte",
      "@testing-library/svelte",
      "@testing-library/svelte-core"
    ],
    resolve: {
      conditions: ["node", "module-sync"],
      externalConditions: ["node", "module-sync"]
    }
  },
  test: {
    deps: {
      optimizer: {
        client: { enabled: false }
      }
    },
    server: {
      deps: {
        inline: [
          "svelte",
          "@iconify/svelte",
          "@testing-library/svelte",
          "@testing-library/svelte-core",
          // Node's native loader re-parses this package's 1.5 MB exports map for
          // every icon file it imports; inlining keeps icon loads off that path.
          "@iconify-icons/mdi"
        ]
      }
    },
    environment: "jsdom",
    exclude: ["**/node_modules/**", "**/.svelte-kit/**", "**/dist/**", "**/build/**"],
    include: [
      "src/**/*.test.ts",
      "../../scripts/i18n/content-site-source.test.ts",
      "../../scripts/i18n/migrate-plural-one-keys.test.ts",
      "../../scripts/i18n/migrate-shared-keys.test.ts",
      "../../scripts/i18n/shared-source.test.ts",
      "../../scripts/i18n/sync.test.ts"
    ],
    setupFiles: ["../../test/setup.js"],
    coverage: {
      include: [
        "src/env.ts",
        "src/lib/server/config.ts",
        "src/hooks.server.ts",
        "src/hooks.ts",
        "src/lib/server/region-list-redirect.ts",
        "src/lib/a11y/tablist.ts",
        "src/lib/actions/swipe-region.ts",
        "src/lib/i18n/region.ts",
        "src/lib/i18n/formatter.ts",
        "src/lib/i18n/runtime.ts",
        "src/lib/i18n/client-locale.ts",
        "src/lib/i18n/head-script.ts",
        "src/lib/i18n/route-namespaces.ts",
        "src/lib/server/discord-embed-labels.ts",
        "src/lib/server/available-regions.ts",
        "src/lib/i18n/source-messages.ts",
        "src/lib/icons/mdi.ts",
        "src/lib/promise-cache.ts",
        "src/lib/page-title.ts",
        "src/lib/route-id.ts",
        "src/lib/spoiler-query.ts",
        "src/lib/region-query.ts",
        "src/lib/server/page-cache.ts",
        "src/lib/server/composed-image.ts",
        "src/lib/composed-image.ts",
        "src/routes/img/[...path]/+server.ts",
        "src/routes/api/notifications/+server.ts",
        "src/lib/region-routes.ts",
        "src/lib/honor-degree.ts",
        "src/lib/tools-site.ts",
        "src/lib/media-lab-site.ts",
        "src/lib/support-provider-url.ts",
        "src/lib/server/music-list.ts",
        "src/lib/server/music-detail.ts",
        "src/lib/server/gacha-detail.ts",
        "src/lib/server/gacha-list.ts",
        "src/lib/server/unit-detail.ts",
        "src/lib/server/gacha-probability.ts",
        "src/lib/server/game-news.ts",
        "src/lib/server/home-latest-data.ts",
        "src/lib/server/home-page-data.ts",
        "src/lib/server/honor-list.ts",
        "src/lib/server/mission-list.ts",
        "src/lib/server/catalogue-data.ts",
        "src/lib/server/event-detail.ts",
        "src/lib/server/title-preview.ts",
        "src/lib/server/virtual-live-detail.ts",
        "src/lib/server/response-values.ts",
        "src/lib/server/secure-random.ts",
        "src/lib/server/mysekai.ts",
        "src/lib/server/mysekai-soundtrack-download.ts",
        "src/lib/server/content-disposition.ts",
        "src/lib/assets/index.ts",
        "src/lib/assets/music-video.ts",
        "src/lib/domain/mysekai.ts",
        "src/lib/domain/virtual-live.ts",
        "src/lib/domain/virtual-live-sessions.ts",
        "src/lib/domain/current-event-stage.ts",
        "src/lib/domain/detail-gallery.ts",
        "src/lib/domain/home-latest.ts",
        "src/lib/domain/gacha-schedule.ts",
        "src/lib/domain/event-list-order.ts",
        "src/lib/components/card/card-presentation.ts",
        "src/lib/components/card/HomeLatestCardArt.svelte",
        "src/lib/domain/stamp.ts",
        "src/lib/domain/game-news-list.ts",
        "src/lib/domain/comic.ts",
        "src/lib/domain/costume.ts",
        "src/lib/components/shared/preview-dialog-focus.ts",
        "src/lib/components/shared/active-filter-bar.ts",
        "src/lib/server/stamps.ts",
        "src/lib/server/comics.ts",
        "src/lib/server/character-list.ts",
        "src/lib/server/character-detail.ts",
        "src/lib/domain/character-groups.ts",
        "src/lib/domain/character.ts",
        "src/lib/server/costumes.ts",
        "src/lib/paged-list.svelte.ts",
        "src/lib/list-return.ts",
        "src/lib/list-return.svelte.ts",
        "src/lib/soundtrack-player.svelte.ts",
        "src/lib/deployment-update.svelte.ts",
        "src/lib/i18n/streamed-translator.svelte.ts",
        "src/lib/onboarding.ts",
        "src/lib/filter-onboarding.ts",
        "src/lib/site-updates.ts",
        "src/lib/site-version-label.ts",
        "src/lib/components/mission/catalogue-groups.ts",
        "src/lib/components/shared/title-preview-labels.ts",
        "src/lib/domain/honor.ts",
        "src/lib/domain/mission.ts",
        "src/lib/domain/mission-overview.ts",
        "src/lib/domain/honor-summary.ts",
        "src/lib/domain/reward-item.ts",
        "src/lib/domain/title-preview.ts",
        "src/lib/domain/unit-detail.ts",
        "src/lib/domain/unit-icon.ts",
        "src/lib/domain/music-youtube.ts",
        "src/lib/domain/music-difficulty.ts",
        "src/lib/domain/music-chart-preview.ts",
        "src/lib/components/music/MusicPlaybackCard.svelte",
        "src/lib/components/music/MusicVocalSelector.svelte",
        "src/lib/components/music/MusicPreviewCard.svelte",
        "src/lib/components/music/MusicMvPlayer.svelte",
        "src/lib/components/music/MusicYoutubeCard.svelte",
        "src/lib/components/music/MusicDetailInfoCard.svelte",
        "src/lib/components/music/MusicDetailHero.svelte",
        "src/lib/components/music/MusicDifficultyCard.svelte",
        "src/lib/components/music/MusicListCard.svelte",
        "src/lib/components/shared/DetailPageSkeleton.svelte",
        "src/lib/components/shared/DetailHeroStage.svelte",
        "src/lib/styles/card-list.ts",
        "src/lib/styles/current-event-stage.ts",
        "src/lib/styles/game-news-list.ts",
        "src/lib/styles/music-list.ts",
        "src/lib/styles/reward-chip.ts",
        "src/lib/styles/stage-card.ts",
        "src/routes/api/gacha/[region]/[id]/pull/+server.ts",
        "src/routes/api/gacha/[region]/[id]/pull/pull-behavior.ts",
        "src/routes/api/gacha/[region]/[id]/pull/pull-pool.ts",
        "src/routes/card/[region]/[id]/+page.server.ts",
        "src/routes/character/[region]/[id]/+page.server.ts",
        "src/routes/event/[region]/[id]/+page.server.ts",
        "src/routes/gacha/[region]/[id]/+page.server.ts",
        "src/routes/music/[region]/[id]/+page.server.ts",
        "src/routes/events/[region]/data/+server.ts",
        "src/routes/+page.server.ts",
        "src/routes/news/[region]/+page.server.ts",
        "src/routes/news/[region]/region-options.ts",
        "src/routes/honors/[region]/+page.server.ts",
        "src/routes/honors/[region]/preview/[kind]/[id]/+server.ts",
        "src/routes/missions/[region]/+page.server.ts",
        "src/routes/missions/[region]/parameter-groups/[id]/levels/+server.ts",
        "src/routes/unit/[region]/[unit]/+page.server.ts",
        "src/routes/unit/[region]/[unit]/songs/+server.ts",
        "src/lib/server/unit-songs.ts",
        "src/routes/+layout.server.ts",
        "src/routes/+layout.ts",
        "src/routes/musics/[region]/+page.server.ts",
        "src/routes/musics/[region]/data/+server.ts",
        "src/routes/musics/[region]/metadata/+server.ts",
        "src/routes/music/[region]/[id]/download/+server.ts",
        "src/routes/virtual-live/[region]/[id]/+page.server.ts",
        "src/routes/virtual-live/[region]/[id]/timeline/[setlistId]/+server.ts",
        "src/routes/mysekai/fixtures/[region]/+page.server.ts",
        "src/routes/mysekai/fixtures/[region]/data/+server.ts",
        "src/routes/mysekai/fixture/[region]/[id]/+page.server.ts",
        "src/routes/mysekai/materials/[region]/+page.server.ts",
        "src/routes/mysekai/material/[region]/[id]/+page.server.ts",
        "src/routes/mysekai/photo-frames/[region]/+page.server.ts",
        "src/routes/mysekai/shop/[region]/+page.server.ts",
        "src/routes/mysekai/soundtracks/[region]/+page.server.ts",
        "src/routes/mysekai/soundtracks/[region]/data/+server.ts",
        "src/routes/mysekai/soundtracks/[region]/[id]/download/+server.ts",
        "src/routes/stamps/[region]/+page.server.ts",
        "src/routes/stamps/[region]/data/+server.ts",
        "src/routes/comics/[region]/+page.server.ts",
        "src/routes/costumes/[region]/+page.server.ts",
        "src/routes/costumes/[region]/data/+server.ts",
        "src/routes/costume/[region]/[id]/+page.server.ts"
      ],
      reporter: ["lcov"]
    }
  }
});
