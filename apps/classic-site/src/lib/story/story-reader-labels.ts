import type { I18nTranslator } from "@platform/i18n-runtime";
import { createI18nFormatter } from "#media-lab/lib/i18n/formatter.js";
import type { ClassicStoryCategoryName } from "#classic/story/classic-story.js";

// Wording shared by the text and Live2D reader routes; it sits here so the i18n source check
// reads its keys in the `story-reader` namespace.

export const categoryLabels = (
  translate: I18nTranslator
): Record<ClassicStoryCategoryName, string> => ({
  eventStory: translate("storyReader.selectValue.eventStory"),
  unitStory: translate("storyReader.selectValue.unitStory"),
  charaStory: translate("storyReader.selectValue.charaStory"),
  cardStory: translate("storyReader.selectValue.cardStory"),
  areaTalk: translate("storyReader.selectValue.areaTalk"),
  specialStory: translate("storyReader.selectValue.specialStory"),
  mysekaiTalk: translate("storyReader.selectValue.mysekaiTalk"),
  liveTalk: translate("storyReader.selectValue.liveTalk")
});

export const selectorLabels = (translate: I18nTranslator, locale = "en") => ({
  title: translate("shared.nav.storyReader"),
  filter: selectorFilterLabels(translate, locale),
  breadcrumb: translate("storyReader.breadcrumb.label"),
  loadFailed: translate("storyReader.picker.loadFailed"),
  grid: {
    character: translate("shared.game.character"),
    selectAll: translate("storyReader.filter.selectAll"),
    clear: translate("shared.action.clear"),
    empty: translate("storyReader.state.notFound")
  }
});

export const readerStateLabels = (translate: I18nTranslator) => ({
  regionUnavailable: translate("storyReader.state.regionUnavailable"),
  unavailable: translate("storyReader.state.unavailable"),
  unsupported: translate("storyReader.state.unsupported"),
  scenarioError: translate("storyReader.state.scenarioError")
});

export const snippetLabels = (translate: I18nTranslator) => ({
  fullScreenText: translate("storyReader.snippet.FullScreenText"),
  telop: translate("storyReader.snippet.Telop"),
  changeBackground: translate("storyReader.snippet.ChangeBackground"),
  showBackground: translate("storyReader.snippet.ShowBackground"),
  movie: translate("storyReader.snippet.Movie"),
  showMovie: translate("storyReader.snippet.ShowMovie"),
  bgm: translate("storyReader.snippet.BGM"),
  se: translate("storyReader.snippet.SE"),
  noSound: translate("storyReader.snippet.NoSound"),
  play: translate("shared.action.play"),
  stop: translate("storyReader.textOnly.voice.stop"),
  download: translate("storyReader.classic.download")
});

export const storyHeaderLabels = (translate: I18nTranslator) => ({
  introduction: translate("storyReader.classic.introduction"),
  releaseCondition: translate("storyReader.classic.releaseCondition")
});

export const live2dLabels = (translate: I18nTranslator) => ({
  loadReady: translate("storyReader.live2d.loadButton.ready"),
  loadLoading: translate("storyReader.live2d.loadButton.loading"),
  loadLoaded: translate("storyReader.live2d.loadButton.loaded"),
  fullScreen: translate("storyReader.live2d.toggleFullScreen"),
  pageFullScreen: translate("storyReader.live2d.togglePageFullScreen"),
  exitPageFullScreen: translate("storyReader.live2d.exitPageFullScreen"),
  showSettings: translate("storyReader.live2d.showSettings"),
  hideSettings: translate("storyReader.live2d.hideSettings"),
  autoPlay: translate("storyReader.live2d.autoPlay"),
  textAnimation: translate("storyReader.live2d.settings.textAnimation"),
  showUI: translate("storyReader.live2d.settings.showUI"),
  showWarning: translate("storyReader.live2d.settings.showWarning"),
  bgmVolume: translate("storyReader.live2d.settings.bgmVolume"),
  voiceVolume: translate("storyReader.live2d.settings.voiceVolume"),
  seVolume: translate("storyReader.live2d.settings.seVolume"),
  progressScenario: translate("storyReader.live2d.progress.getScenarioData"),
  progressMedia: translate("storyReader.live2d.progress.loadMedia"),
  progressModelData: translate("storyReader.live2d.progress.loadModelData"),
  progressModelAssets: translate("storyReader.live2d.progress.loadModelAssets"),
  progressModelMotion: translate("storyReader.live2d.progress.loadModelMotion"),
  progressCanvas: translate("storyReader.live2d.progress.loadModelToCanvas"),
  storyEnded: translate("storyReader.live2d.storyEnded"),
  next: translate("storyReader.player.controls.next"),
  loadFailed: translate("storyReader.live2d.loadFailed"),
  mediaMissing: translate("storyReader.live2d.mediaMissing"),
  progressTranslation: translate("storyReader.live2d.progress.translation"),
  regenerateTranslation: translate("storyReader.live2d.regenerateTranslation"),
  regeneratingTranslation: translate("storyReader.live2d.regeneratingTranslation"),
  translationNotConfigured: translate("storyReader.live2d.error.translationNotConfigured"),
  translationTimedOut: translate("storyReader.live2d.error.translationTimedOut"),
  noScenarioData: translate("storyReader.live2d.error.noScenarioData")
});

export const mysekaiTalkLabels = (translate: I18nTranslator) => ({
  character: translate("shared.game.character"),
  clear: translate("shared.action.clear"),
  selectAll: translate("storyReader.filter.selectAll"),
  supportingUnit: translate("storyReader.mysekai.supportingUnit.caption"),
  fixtureFilter: translate("storyReader.mysekai.fixtureFilter.caption"),
  fixtureAll: translate("storyReader.mysekai.fixtureFilter.all"),
  withFixture: translate("storyReader.mysekai.fixtureFilter.withFixture"),
  withoutFixture: translate("storyReader.mysekai.fixtureFilter.withoutFixture"),
  pagination: translate("storyReader.mysekai.pagination"),
  unavailable: translate("storyReader.mysekai.unavailable"),
  loadError: translate("storyReader.mysekai.loadError"),
  play: translate("shared.action.play"),
  stop: translate("storyReader.textOnly.voice.stop"),
  download: translate("storyReader.classic.download")
});

export const readerNavLabels = (translate: I18nTranslator) => ({
  nav: {
    nav: translate("storyReader.player.nav.label"),
    previous: translate("storyReader.player.nav.previous"),
    next: translate("storyReader.player.nav.next")
  },
  toText: translate("storyReader.modes.textOnly.title"),
  toLive2d: translate("storyReader.modes.live2dPlayer.title"),
  source: {
    event: translate("shared.action.viewEvent"),
    card: translate("storyReader.source.card"),
    character: translate("storyReader.source.character")
  },
  external: translate("shared.shell.opensInNewWindow")
});

export const selectorFilterLabels = (translate: I18nTranslator, locale: string) => {
  const tf = createI18nFormatter(locale, translate);
  return {
    eventCount: (count: number) => tf("storyReader.picker.eventCount", { count }),
    cardCount: (count: number) => tf("storyReader.picker.cardCount", { count }),
    filter: translate("storyReader.filter.caption"),
    search: translate("storyReader.filter.search"),
    sort: translate("storyReader.filter.sort"),
    sortOrder: translate("storyReader.filter.sortOrder"),
    sortBy: translate("storyReader.picker.sortBy"),
    ascending: translate("storyReader.filter.ascending"),
    descending: translate("storyReader.filter.descending"),
    reset: translate("storyReader.filter.reset"),
    loadMore: translate("storyReader.picker.loadMore"),
    noMatch: translate("storyReader.picker.noMatch"),
    eventType: translate("storyReader.picker.filterEventType"),
    unit: translate("shared.game.unit"),
    mixedUnit: translate("shared.game.mixedUnit"),
    rarity: translate("shared.game.rarity"),
    attribute: translate("shared.game.attribute"),
    skill: translate("shared.game.skill"),
    eventSortBy: {
      id: translate("storyReader.picker.sortById"),
      startAt: translate("storyReader.picker.sortByStartAt")
    },
    cardSortBy: {
      id: translate("storyReader.picker.cardSortById"),
      releaseAt: translate("storyReader.picker.cardSortByReleaseAt")
    },
    eventTypes: {
      marathon: translate("shared.game.eventType.marathon"),
      cheerful_carnival: translate("shared.game.eventType.cheerfulCarnival"),
      world_bloom: translate("shared.game.eventType.worldLink")
    } as Record<string, string>,
    rarityBirthday: translate("storyReader.filter.rarityBirthday"),
    showUnreleased: translate("storyReader.picker.showUnreleased"),
    attrs: {
      cute: translate("storyReader.filter.attr.cute"),
      mysterious: translate("storyReader.filter.attr.mysterious"),
      cool: translate("storyReader.filter.attr.cool"),
      happy: translate("storyReader.filter.attr.happy"),
      pure: translate("storyReader.filter.attr.pure")
    } as Record<string, string>,
    skills: {
      score_up: translate("storyReader.filter.skill.score_up"),
      judgment_up: translate("storyReader.filter.skill.judgment_up"),
      life_recovery: translate("storyReader.filter.skill.life_recovery"),
      perfect_score_up: translate("storyReader.filter.skill.perfect_score_up"),
      life_score_up: translate("storyReader.filter.skill.life_score_up")
    } as Record<string, string>
  };
};

export type SelectorFilterLabels = ReturnType<typeof selectorFilterLabels>;

/** Cast list, background preview, BGM player, SE cues. */
export const readerExtraLabels = (translate: I18nTranslator) => ({
  cast: translate("storyReader.textOnly.cast"),
  seStop: translate("storyReader.textOnly.row.seStop"),
  seLoop: translate("storyReader.textOnly.row.seLoop"),
  preview: {
    open: translate("storyReader.textOnly.preview.open"),
    title: translate("storyReader.textOnly.row.background"),
    download: translate("storyReader.textOnly.preview.download"),
    openInNewWindow: translate("storyReader.textOnly.preview.openInNewWindow"),
    close: translate("shared.action.close")
  },
  bgm: {
    open: translate("storyReader.textOnly.audio.openPlayer"),
    title: translate("storyReader.textOnly.row.bgm"),
    play: translate("shared.action.play"),
    pause: translate("shared.action.pause"),
    seek: translate("storyReader.textOnly.audio.seek"),
    volume: translate("storyReader.textOnly.audio.volume"),
    download: translate("storyReader.textOnly.audio.download"),
    unavailable: translate("storyReader.textOnly.audio.unavailable"),
    fetching: translate("storyReader.textOnly.audio.downloadProgress.fetchingAudio"),
    ready: translate("storyReader.textOnly.audio.downloadProgress.ready"),
    failed: translate("shared.status.downloadFailed"),
    cancelled: translate("shared.status.downloadCancelled"),
    cancel: translate("storyReader.textOnly.audio.downloadClose"),
    close: translate("shared.action.close")
  }
});

export type ReaderExtraLabels = ReturnType<typeof readerExtraLabels>;

export const playerControlLabels = (translate: I18nTranslator) => ({
  restart: translate("storyReader.player.controls.restart"),
  previous: translate("storyReader.player.controls.previous"),
  next: translate("storyReader.player.controls.next"),
  autoplay: translate("storyReader.player.controls.autoplay"),
  textLog: translate("storyReader.player.controls.textLog"),
  textLogClose: translate("storyReader.player.controls.textLogClose"),
  textLogEmpty: translate("storyReader.player.controls.textLogEmpty"),
  hideInterface: translate("storyReader.player.controls.hideInterface"),
  showInterface: translate("storyReader.player.controls.showInterface"),
  reload: translate("storyReader.player.controls.reload"),
  rotateToPlay: translate("storyReader.player.hint.rotateToPlay")
});

export type PlayerControlLabels = ReturnType<typeof playerControlLabels>;
