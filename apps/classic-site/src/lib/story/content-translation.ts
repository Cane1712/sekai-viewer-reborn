// The kit's content translation helpers the story pages use. The media lab reads the community
// files only and keeps the mode in localStorage alone (`content-translation.svelte.ts`).
export {
  CONTENT_TRANS_MODES,
  CONTENT_TRANS_MODE_STORAGE_KEY,
  CONTENT_TRANSLATION_BASE_URL,
  CONTENT_TRANSLATION_FALLBACK_LANGUAGE,
  DEFAULT_CONTENT_TRANS_MODE,
  composeCharacterName,
  contentTransLines,
  contentTransText,
  contentTranslationLanguage,
  fetchContentTranslationFile,
  interpolateContentTranslation,
  isContentTranslationFile,
  readTranslationKey,
  type ContentTransMode,
  type ContentTranslationFile
} from "@platform/ui-classic/content-translation";
