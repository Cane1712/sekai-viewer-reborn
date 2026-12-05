# @platform/i18n-runtime

## 0.4.0

### Minor Changes

- da5d991: The interface language menu is now a searchable list. It finds languages by native name, English name, code, or their name in the current interface language, suggests the languages the browser prefers, and lists every language in up to three columns, depending on the available width (one column on phones). Escape first clears a search, then closes the menu. On phones, the settings panel shows one language row that opens a full-height language dialog; choosing a language keeps the settings panel open and returns focus to the row. On a first visit without a saved language, the server picks the interface language from the browser's `Accept-Language` header instead of the site default; it does not save that choice, and detected pages, page data, and the `content-site` home data endpoint answer with `Vary: Accept-Language`.

  `@platform/i18n-runtime` adds `matchUiLocale`, `resolveUiLocaleFromAcceptLanguage`, `resolveRequestUiLocale`, `varyOnDetectedUiLocale`, `suggestUiLocales`, `filterUiLocales`, `getUiLocaleDisplayNames`, and `uiLocaleEnglishNameByCode`. `@platform/ui-shell` adds the `LanguagePicker` and `LanguagePickerDialog` components. `@apps/account-site` is rebuilt against the new `@platform/ui-shell`; its pages do not change.

## 0.3.0

### Minor Changes

- 98a935b: tools-site and media-lab-site now offer all 29 interface languages, listed by native name in the language selector, and load translations from their own dictionaries in `sekai-i18n-reborn`, falling back to English when a translation is missing. tools-site gains a language selector in the header and mobile settings menu. Both sites render the selected language and text direction on the page, so Arabic and Hebrew display right to left. `@platform/i18n-runtime` now exports the native locale names and the root `<html lang dir>` page transform that content-site already used. tools-site layout mirrors in right-to-left languages: alignment, borders, the ranking switch and directional arrows follow the reading direction.

## 0.2.0

### Minor Changes

- b39daaf: Expand the content-site UI locale registry while keeping other apps restricted to their current dictionary-backed choices.

  Derive dictionary mappings from the shared locale registry and include SSR locale handling in coverage collection, with regressions for streamed document attributes.

- 806897b: Add shared supported UI locale configuration and locale normalization helpers.

## 0.1.3

### Patch Changes

- 615125d: Add the opt-in Prismatic Archive foundation with additive semantic tokens, a
  persistent desktop rail option, and localized skip-to-content navigation. Update
  the content-site home to foreground the current event, group recent releases,
  and clarify its database directory and version provenance. Add deterministic
  browser visual-regression coverage for the streamed current-event banner. Simplify
  the card-list sorting controls to icon-only buttons. Add artifact-backed visual
  failure review and a manual, artifact-only baseline candidate workflow; CI never
  updates or commits snapshots automatically.
  Ensure content-site waits for its target locale dictionary during SSR and client
  navigations, retaining the previous complete locale while a user-requested
  locale change loads instead of visibly resetting to English fallback text.
  Bound remote dictionary cache lookups so timed-out requests are aborted and
  evicted for safe retry rather than permanently poisoning a locale/namespace key.
- d9ac1e8: Keep resolved translations visible while a streamed locale refresh loads, preventing
  temporary fallback text from replacing an already translated interface. Abort and
  evict timed-out remote dictionary requests so a later locale or namespace load can
  safely retry instead of reusing a failed in-flight result.

## 0.1.2

### Patch Changes

- b673737: Move scoped i18n bundle loading into the shared runtime package and make page-local
  translation fallbacks side-effect-free while streamed locale requests resolve.

## 0.1.1

### Patch Changes

- 6721ff0: Extract remote dictionary loading and `svelte-i18n` registration into the shared runtime package for CDN-backed app dictionaries.
