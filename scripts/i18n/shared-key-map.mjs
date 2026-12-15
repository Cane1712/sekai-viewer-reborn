/**
 * Maps every key in `packages/i18n-source/shared/shared.json` to the per-site keys it
 * replaced. The apps now use the shared keys and the old keys are gone from the viewer
 * source; the map stays as the migration record for the translation repository. The migration copies the first translated candidate, so the order matters:
 * content-site first (its translations have the longest review history), then tools-site,
 * then media-lab-site. Exceptions: where the shared English was reworded to match one site
 * (`rewordedSharedKeys`), that site comes first so its translation wins; the time units put
 * the tracker first because its translations use the duration form ("時間", not "時").
 *
 * Merge by meaning: tab, category, and mode names stay per site even when their English
 * equals a shared field label (see `shared-allowlist.json`).
 *
 * A shared key added after the migration replaced no per-site key and maps to `[]`.
 */
const content = (namespace, key) => ({ site: "content-site", namespace, key });
const tools = (namespace, key) => ({ site: "tools-site", namespace, key });
const media = (namespace, key) => ({ site: "media-lab-site", namespace, key });

export const sharedKeyMap = {
  "shared.action.backToHome": [
    tools("common", "errorPage.homeAction"),
    media("common", "errorPage.homeAction"),
    content("common", "updates.backToHome"),
    content("error", "errorPage.homeAction")
  ],
  "shared.action.clear": [
    content("common", "clearLabel"),
    media("story-reader", "storyReader.picker.filterClear")
  ],
  "shared.action.close": [
    content("common", "closeLabel"),
    content("character", "characterMissionClose"),
    content("mission", "mission.close"),
    tools("common", "settings.closeLanguageDialog"),
    tools("tracker", "tracker.goalClose"),
    media("common", "settings.closeLanguageDialog"),
    media("story-reader", "storyReader.textOnly.preview.close")
  ],
  "shared.action.pause": [
    content("music", "musicPreviewPauseLabel"),
    media("story-reader", "storyReader.textOnly.audio.pause"),
    media("live2d", "live2d.modelViewer.controls.pause")
  ],
  "shared.action.play": [
    content("music", "musicPreviewPlayLabel"),
    media("story-reader", "storyReader.textOnly.audio.play")
  ],
  "shared.action.playVoice": [
    content("virtual-live", "virtualLiveTimelineVoicePlay"),
    media("story-reader", "storyReader.textOnly.voice.play")
  ],
  "shared.action.retry": [
    content("common", "listRetry"),
    content("music", "musicMvRetry"),
    tools("tracker", "tracker.retry"),
    media("story-reader", "storyReader.picker.retry"),
    media("story-reader", "storyReader.player.loading.retry")
  ],
  "shared.action.supportProject": [
    content("home", "support.cta"),
    tools("common", "support.cta"),
    media("home", "support.cta")
  ],
  "shared.action.tryAgain": [
    content("character", "characterMissionRetry"),
    content("comic", "comic.retry"),
    content("costume", "costume.retry"),
    content("honor", "honor.retry"),
    content("mission", "mission.retry"),
    content("mysekai", "mysekai.retry"),
    content("stamp", "stamp.retry"),
    content("unit", "unitRetry"),
    tools("common", "errorPage.retryAction"),
    media("common", "errorPage.retryAction")
  ],
  "shared.action.viewEvent": [
    content("home", "currentEvent.viewEvent"),
    tools("tracker", "tracker.viewEvent"),
    media("story-reader", "storyReader.source.event")
  ],
  "shared.game.attribute": [
    content("common", "attributeLabel"),
    media("story-reader", "storyReader.picker.filterAttr")
  ],
  "shared.game.character": [
    content("common", "characterLabel"),
    content("character", "characterPageTitlePrefix"),
    content("costume", "costume.characterTitle"),
    content("mission", "mission.characterPickerTitle"),
    content("music", "musicDetailVocalCharacterLabel"),
    content("mysekai", "mysekai.characterLabel"),
    content("stamp", "stamp.characterTitle"),
    media("story-reader", "storyReader.picker.filterCharacter")
  ],
  "shared.game.countdown.endsIn": [
    content("common", "countdownEndsIn"),
    tools("tracker", "tracker.countdownEndsIn")
  ],
  "shared.game.countdown.startsIn": [
    content("common", "countdownStartsIn"),
    tools("tracker", "tracker.countdownStartsIn")
  ],
  "shared.game.difficulty": [
    content("music", "musicDetailDifficultyLabel"),
    tools("music-recommender", "musicRecommender.difficulty")
  ],
  "shared.game.eventType.cheerfulCarnival": [
    content("event", "eventTypeValues.cheerfulCarnival"),
    content("server", "discordEmbedEventCheerfulCarnival"),
    content("virtual-live", "virtualLiveType.cheerful_carnival"),
    tools("tracker", "tracker.eventType.cheerfulCarnival"),
    media("story-reader", "storyReader.picker.eventTypeCheerfulCarnival")
  ],
  "shared.game.eventType.marathon": [
    content("event", "eventTypeValues.marathon"),
    content("server", "discordEmbedEventMarathon"),
    tools("tracker", "tracker.eventType.marathon"),
    media("story-reader", "storyReader.picker.eventTypeMarathon")
  ],
  "shared.game.eventType.worldLink": [
    content("event", "eventTypeValues.worldLink"),
    content("event", "world_bloom"),
    content("server", "discordEmbedEventWorldLink"),
    tools("tracker", "tracker.worldBloom")
  ],
  "shared.game.mixedUnit": [
    content("common", "mixedUnitLabel"),
    content("common", "mixed"),
    media("story-reader", "storyReader.picker.mixedUnit")
  ],
  "shared.game.rarity": [
    content("common", "rarityLabel"),
    content("common", "filterGuide.steps.rarity.title"),
    content("costume", "costume.rarityTitle"),
    content("gacha", "simulatorRarityStats"),
    media("story-reader", "storyReader.picker.filterRarity")
  ],
  "shared.game.region": [
    tools("music-recommender", "musicRecommender.region"),
    media("story-reader", "storyReader.meta.region")
  ],
  "shared.game.skill": [
    content("card", "cardSkillTitle"),
    content("card", "cardListFilterSkillLabel"),
    media("story-reader", "storyReader.picker.filterSkill")
  ],
  "shared.game.unit": [
    content("common", "unitLabel"),
    content("mysekai", "mysekai.unit"),
    content("unit", "unitPageTitlePrefix"),
    media("story-reader", "storyReader.picker.filterUnit")
  ],
  // Retired from the UI; kept only until rollout step 4 (`--delete-old`) has removed the old keys.
  "shared.settings.allLanguages": [
    content("common", "settings.allLanguages"),
    tools("common", "settings.allLanguages"),
    media("common", "settings.allLanguages")
  ],
  "shared.settings.dateFormat": [],
  "shared.settings.formatAuto": [],
  "shared.settings.hour12": [],
  "shared.settings.hour24": [],
  "shared.settings.interfaceLanguage": [
    content("common", "settings.interfaceLanguage"),
    tools("common", "settings.interfaceLanguage"),
    media("common", "settings.interfaceLanguage")
  ],
  // Retired from the UI; kept only until rollout step 4 (`--delete-old`) has removed the old keys.
  "shared.settings.noMatchingLanguage": [
    content("common", "settings.noMatchingLanguage"),
    tools("common", "settings.noMatchingLanguage"),
    media("common", "settings.noMatchingLanguage")
  ],
  // Retired from the UI; kept only until rollout step 4 (`--delete-old`) has removed the old keys.
  "shared.settings.searchLanguages": [
    content("common", "settings.searchLanguages"),
    tools("common", "settings.searchLanguages"),
    media("common", "settings.searchLanguages")
  ],
  // Retired from the UI; kept only until rollout step 4 (`--delete-old`) has removed the old keys.
  "shared.settings.searchLanguagesPlaceholder": [
    content("common", "settings.searchLanguagesPlaceholder"),
    tools("common", "settings.searchLanguagesPlaceholder"),
    media("common", "settings.searchLanguagesPlaceholder")
  ],
  // Retired from the UI; kept only until rollout step 4 (`--delete-old`) has removed the old keys.
  "shared.settings.suggestedLanguages": [
    content("common", "settings.suggestedLanguages"),
    tools("common", "settings.suggestedLanguages"),
    media("common", "settings.suggestedLanguages")
  ],
  "shared.settings.switchInterfaceLanguage": [
    tools("common", "aria.switchUiLanguage"),
    media("common", "aria.switchUiLanguage")
  ],
  "shared.settings.timeFormat": [],
  "shared.settings.title": [
    content("common", "settings.title"),
    tools("common", "settings.title"),
    media("common", "settings.title")
  ],
  "shared.shell.closeSidebar": [
    tools("common", "navigation.closeSidebar"),
    media("common", "navigation.closeSidebar"),
    content("common", "aria.closeSidebar")
  ],
  "shared.shell.collapseSidebar": [
    tools("common", "navigation.collapseSidebar"),
    media("common", "navigation.collapseSidebar"),
    content("common", "aria.collapseSidebar")
  ],
  "shared.shell.contentSite": [
    tools("common", "navigation.contentSite"),
    media("common", "navigation.contentSite")
  ],
  "shared.shell.eventTracker": [
    content("common", "eventTrackerLink"),
    tools("common", "navigation.eventTracker"),
    tools("tracker", "tracker.title")
  ],
  "shared.shell.expandSidebar": [
    tools("common", "navigation.expandSidebar"),
    media("common", "navigation.expandSidebar"),
    content("common", "aria.expandSidebar")
  ],
  "shared.shell.home": [
    content("common", "home"),
    tools("common", "navigation.home"),
    media("common", "navigation.home")
  ],
  "shared.shell.loadingPage": [
    content("common", "aria.loadingPage"),
    tools("common", "navigation.loadingPage"),
    media("common", "navigation.loadingPage")
  ],
  "shared.shell.moreSites": [
    content("common", "navigation.moreSites"),
    tools("common", "navigation.moreSites"),
    media("common", "navigation.moreSites")
  ],
  "shared.shell.musicRecommender": [
    content("common", "navigation.musicRecommender"),
    tools("common", "musicRecommender.navigation")
  ],
  "shared.shell.navigation": [
    content("common", "navigation.sidebarTitle"),
    tools("common", "navigation.sidebar"),
    media("common", "navigation.sidebar")
  ],
  "shared.shell.openSidebar": [
    tools("common", "navigation.openSidebar"),
    media("common", "navigation.openSidebar"),
    content("common", "aria.openSidebar")
  ],
  "shared.shell.opensInNewWindow": [
    content("common", "notification.opensInNewWindow"),
    tools("common", "notification.opensInNewWindow"),
    media("common", "notification.opensInNewWindow")
  ],
  "shared.shell.skinClassic": [],
  "shared.shell.skinLabel": [],
  "shared.shell.skinReborn": [],
  "shared.shell.skipToMain": [
    content("common", "aria.skipToMainContent"),
    tools("common", "navigation.skipToMain"),
    media("common", "navigation.skipToMain")
  ],
  "shared.shell.storyReader": [
    content("common", "navigation.storyReader"),
    media("common", "navigation.storyReader"),
    media("home", "home.tracks.storyReader.title"),
    media("story-reader", "storyReader.landing.title")
  ],
  "shared.shell.support": [
    content("common", "navigation.support"),
    tools("common", "navigation.support"),
    media("common", "navigation.support")
  ],
  "shared.status.downloadCancelled": [
    content("common", "audioDownloadStages.cancelled"),
    media("story-reader", "storyReader.textOnly.audio.downloadProgress.cancelled")
  ],
  "shared.status.downloadFailed": [
    content("common", "audioDownloadStages.failed"),
    media("story-reader", "storyReader.textOnly.audio.downloadProgress.failed")
  ],
  "shared.status.notAvailable": [
    content("character", "characterValueUnavailable"),
    content("virtual-live", "virtualLiveValueUnavailable"),
    tools("music-recommender", "musicRecommender.notAvailable"),
    tools("tracker", "tracker.unavailable")
  ],
  "shared.status.voiceUnavailable": [
    content("virtual-live", "virtualLiveTimelineVoiceUnavailable"),
    media("story-reader", "storyReader.textOnly.voice.unavailable")
  ],
  "shared.theme.auto": [
    content("common", "themeMode.auto"),
    tools("common", "theme.auto"),
    media("common", "theme.auto")
  ],
  "shared.theme.dark": [
    content("common", "themeMode.dark"),
    tools("common", "theme.dark"),
    media("common", "theme.dark")
  ],
  // Retired from the UI; kept only until rollout step 4 (`--delete-old`) has removed the old keys.
  "shared.theme.default": [
    content("common", "themeName.default"),
    tools("common", "theme.default"),
    media("common", "theme.default")
  ],
  "shared.theme.light": [
    content("common", "themeMode.light"),
    tools("common", "theme.light"),
    media("common", "theme.light")
  ],
  "shared.theme.kaito": [],
  "shared.theme.len": [],
  "shared.theme.luka": [],
  "shared.theme.meiko": [],
  // Retired from the UI; kept only until rollout step 4 (`--delete-old`) has removed the old keys.
  "shared.theme.mint": [
    content("common", "themeName.mint"),
    tools("common", "theme.mint"),
    media("common", "theme.mint")
  ],
  "shared.theme.miku": [],
  "shared.theme.mode": [tools("common", "theme.mode"), media("common", "theme.mode")],
  "shared.theme.palette": [tools("common", "theme.palette"), media("common", "theme.palette")],
  "shared.theme.rin": [],
  // Retired from the UI; kept only until rollout step 4 (`--delete-old`) has removed the old keys.
  "shared.theme.sakura": [
    content("common", "themeName.sakura"),
    tools("common", "theme.sakura"),
    media("common", "theme.sakura")
  ],
  "shared.time.day": [
    tools("tracker", "tracker.timeUnit.day"),
    content("common", "labels.timeUnit.day")
  ],
  "shared.time.hour": [
    tools("tracker", "tracker.timeUnit.hour"),
    content("common", "labels.timeUnit.hour")
  ],
  "shared.time.minute": [
    tools("tracker", "tracker.timeUnit.minute"),
    content("common", "labels.timeUnit.minute")
  ],
  "shared.time.second": [
    tools("tracker", "tracker.timeUnit.second"),
    content("common", "labels.timeUnit.second")
  ]
};

/**
 * Shared keys whose English intentionally differs from some of their old keys: every other
 * old key had exactly the shared English when it was deleted from the viewer source.
 */
export const rewordedSharedKeys = [
  "shared.action.backToHome",
  "shared.settings.interfaceLanguage",
  "shared.settings.searchLanguagesPlaceholder",
  "shared.shell.closeSidebar",
  "shared.shell.collapseSidebar",
  "shared.shell.expandSidebar",
  "shared.shell.openSidebar"
];

/** `content-site/common:aria.loadingPage`: how reports and `--overrides` name an old key. */
export const formatOldKey = ({ site, namespace, key }) => `${site}/${namespace}:${key}`;
