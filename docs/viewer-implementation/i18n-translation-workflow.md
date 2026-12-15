# i18n Translation Workflow (sekai-i18n-reborn)

## Overview

Viewer i18n strings live in `sekai-i18n-reborn`, loaded at runtime from CDN.
Source strings are authored in `packages/i18n-source/<site>/*.json` inside
`sekai-viewer-reborn`, then synced to `sekai-i18n-reborn` via
`.github/workflows/i18n-sync.yml`.

| Site             | English source                        | Dictionary path in `sekai-i18n-reborn`     |
| ---------------- | ------------------------------------- | ------------------------------------------ |
| `content-site`   | `packages/i18n-source/content-site`   | `<locale>/<namespace>.json`                |
| `tools-site`     | `packages/i18n-source/tools-site`     | `<locale>/tools-site/<namespace>.json`     |
| `media-lab-site` | `packages/i18n-source/media-lab-site` | `<locale>/media-lab-site/<namespace>.json` |
| shared catalogue | `packages/i18n-source/shared`         | `<locale>/shared/shared.json`              |

The sites reuse namespace names such as `common`, so every site other than
`content-site` syncs into its own subdirectory. `content-site` stays at the
locale root because deployed viewers already load it from there. The mapping is
`siteSyncTargets` in `scripts/i18n/sync.mjs`; a new site needs an entry there.

The `content-site` UI locale registry (`supportedUiLocales` in
`@platform/i18n-runtime`) has five locales: `en`, `ja-JP`, `ko-KR`, `zh-CN`,
and `zh-TW`. The UI codes `ja-JP` and `ko-KR` map to the
dictionary directories `ja` and `ko`; the other codes map to matching directory
names. Locale matching ignores case and accepts `_` in place of `-`; bare `ja`,
`ko`, and `zh` resolve by language subtag to `ja-JP`, `ko-KR`, and `zh-CN`.
A saved value is read like a browser language tag (`matchUiLocale`, below), so
a saved `yue` (Cantonese, formerly a UI locale), `zh-HK`, or `zh-Hant` reads as
`zh-TW`. A saved
locale that is no longer in the registry, such as `fr` or `pt-BR`, counts as no
saved preference, and no dictionary is requested for it.
`tools-site` and `media-lab-site` share this registry and load dictionaries from
`<repoLocale>/<site>/<namespace>.json`, falling back to the local English source
when a dictionary is missing. The three sites share one locale cookie,
`sekai_ui_locale` (see [Shared settings](#shared-settings)).

### Shared settings

The interface language, theme name, theme mode, preferred game region, time
format, and date format are shared by `content-site`, `tools-site`, and
`media-lab-site` in the same browser through the cookies `sekai_ui_locale`,
`sekai_theme_name`, `sekai_theme_mode`, `sekai_preferred_region`,
`sekai_time_format`, and `sekai_date_format`
(`@platform/ui-shell/shared-settings`). They are
written client-side with `Path=/; Max-Age=31536000; SameSite=Lax`, plus
`Domain=<PUBLIC_SHARED_COOKIE_DOMAIN>` when that variable is set (see
[`helm-deployments.md`](helm-deployments.md)) and the page's host belongs to
that domain, and `Secure` on https pages. Otherwise the cookies are host-only.
Writing a domain cookie also removes a host-only cookie of the same name, which
would otherwise be read first. A change on one site applies on the next page
load of another site.

A valid shared cookie wins; otherwise each site falls back to its legacy value
(the `<site>_ui_locale` cookie, content-site's `content_site_preferred_region`
cookie and `localStorage` key, and the `<site>_theme_name` / `<site>_theme_mode`
`localStorage` keys) and, when no shared cookie exists, copies it to the shared
cookie in the browser. A shared value a site cannot parse is left alone, because
it may come from a newer release of another site. A valid shared cookie is
written back on page load, which renews its one-year lifetime.
Legacy values are kept, so an older release still reads them after a rollback,
but are no longer written, except content-site's region `localStorage` key, which
other content-site tabs follow through its `storage` event. Per-page filters,
sort orders, and view modes stay per site. `tools-site` uses the shared region
only to mark the default settings region link outside the tracker;
`media-lab-site` uses it as the primary region when the URL has no `?region=`.

The time format (`auto`, `12`, `24`) and date format (`auto`, `ymd`, `mdy`,
`dmy`) have no legacy value. tools-site and media-lab-site read them in
`+layout.server.ts` with `readDateTimeFormatPreferences` from
`@platform/ui-shell/date-time-format`, so the server render already uses them;
content-site renders the defaults on the server, so every visitor gets the same
HTML, and reads them in the browser on mount (see
[Edge-cacheable pages](streaming-data-patterns.md#edge-cacheable-pages)). A
missing or unknown value is `auto`. The
root layout shares them with every component through
`setDateTimeFormatContext`, and a change in the settings panel
(`DateTimeFormatSettings`) applies at once without a reload. Every displayed
date goes through `formatDateTime` / `getDateTimeFormatter` from that module:
`auto` renders exactly what `Intl.DateTimeFormat(locale, options)` renders for
the interface language; `12`/`24` set the hour cycle; an explicit date format
prints the date as numbers in that order (`2026-12-10`, `12/10/2026`,
`10/12/2026`, or `12-10`, `12/10`, `10/12` where only month and day are shown),
which also replaces a medium or long date style. Time zones stay as each call
site sets them.

### Language chosen in the browser

`content-site`, `tools-site`, and `media-lab-site` never read the locale on the
server and never fetch a dictionary there. Every visitor gets the same HTML,
rendered in the bundled English with `<html lang="en">`, and no response varies
on the language. The browser picks the locale with `resolveBrowserUiLocale`
from `@platform/i18n-runtime`; each site's `resolveVisitorUiLocale`
(`src/lib/i18n/client-locale.ts`) passes it the site's cookies and default:

1. A locale cookie that names a supported locale wins: the shared
   `sekai_ui_locale` first, then the site's legacy `<site>_ui_locale` cookie.
2. Without a recognized cookie (first visit, or an unknown value), the first
   supported entry of `navigator.languages` decides.
   `matchUiLocale` maps tags to the registry: `zh-Hant`, `zh-TW`, `zh-HK`, and
   `zh-MO` → `zh-TW`, other `zh` → `zh-CN`, and `cmn` reads like `zh`
   (`cmn-Hant-TW` → `zh-TW`); Cantonese (`yue`, `yue-*`, and the extlang form
   `zh-yue`) → `zh-TW`, except in the Simplified script (`yue-Hans` → `zh-CN`);
   otherwise a match by language subtag (`en-GB` → `en`).
   Other languages match nothing, so the next entry decides.
3. Otherwise the site default applies: `zh-CN` for `content-site`, `en` for
   `tools-site` and `media-lab-site`.

Detection never writes the cookie; only an explicit choice in the language
picker saves one.

1. An inline script runs before first paint. Its source is
   `createUiLocaleHeadScript` (`packages/i18n-runtime/src/head-script.ts`), one
   function shared by all three sites; each site's `handle` hook writes it in
   place of `<!-- %sekai.i18n.head-script% -->` in `src/app.html`
   (`createUiLocaleHeadScriptTransform`) with the site's cookies, default,
   dictionary base URL, and dictionary files. It picks the locale in the order
   above and sets `lang`. For a locale other than `en` it also sets
   `data-i18n-pending` on `<html>`, removes it after at most 2.5 s, and adds a
   `preconnect` to the dictionary host and `preload` links for the dictionary
   files in that locale, at the URLs the runtime fetches (`shared/shared`,
   `<site>/<namespace>`; content-site has no site prefix). English is not
   fetched: it is read from the source files bundled with the app, in every
   environment, and fills any key the locale's file lacks. content-site
   preloads the route's namespaces (`getRouteI18nNamespaces`,
   `src/lib/i18n/route-namespaces.ts`, via `src/lib/i18n/head-script.ts`);
   tools-site and media-lab-site preload their root layout's namespaces. The
   package test checks the script against `resolveBrowserUiLocale`, and each
   site's `src/app-html-i18n-script.test.ts` runs the rendered `app.html`
   against its `resolveVisitorUiLocale` and runtime URLs to catch drift.
2. While `data-i18n-pending` is set, `@platform/ui-shell/i18n-pending.css`
   (imported by each `app.css`) makes text glyphs transparent
   (`-webkit-text-fill-color`), so layout does not move. Elements marked
   `data-i18n-keep` stay visible, because game data such as card, song, event,
   character, and story names is not interface text. Only the script sets the
   attribute, so with scripts off all text is visible. SVG `<text>` and
   elements that set their own text fill color are not hidden.
3. The universal `src/routes/+layout.ts` calls `loadUiText` from
   `@platform/i18n-runtime`. It returns the bundled English on the server and
   during hydration, so the first client render matches the server. After
   mount, `+layout.svelte` activates the visitor's locale (`activateUiLocale`)
   and calls `invalidate("<site>:ui-locale")`; the load then fetches the
   dictionary through `resolveI18nMessageBundle`, which falls back to English
   after 2.5 s or on an error. When the bundle is applied, or the load fails,
   the layout removes `data-i18n-pending` (`revealPendingUiText`). A dictionary
   file that misses the 2.5 s is not aborted: the remote runtime
   (`createRemoteI18nRuntime`) keeps downloading it for up to 15 s
   (`messageDownloadLimitMs`), caches it when it arrives, and announces it to
   `onLateI18nMessages` listeners. Each root layout (classic-site's included)
   listens and invalidates `<site>:ui-locale` again, so the load reads the
   cached file and the English gives way to the visitor's language without a
   page reload. A file that fails or passes the limit is aborted, announced to
   no one, and fetched again on the next load.
4. The language picker saves the cookie and runs the same activation, so only
   the universal layout load runs again; server loads and page data are not
   reloaded.

The date and time format is held in `$state` read once, not derived from
`data`, because the universal load hands the layout a new data object on every
navigation and language switch (in tools-site and media-lab-site it still
carries the server's first value).

content-site server loads return message keys, such as
`failedToLoadCardData` or `homeEventNoneRunning`, from the `server` namespace;
the page translates them. Routes that show these keys add `server` to their
namespaces. Crawler output (SEO tags and the Discord embed) is always English:
`src/lib/server/discord-embed-labels.ts` reads its labels from the bundled
English source. tools-site and media-lab-site server loads return no
interface text.

### Language picker

All three sites use `LanguagePicker` and `LanguagePickerDialog` from
`@platform/ui-shell`. The picker is a plain listbox of every UI locale in
registry order, each option showing its native name (`uiLocaleNameByCode`) with
the code as secondary text; there is no search, no suggestion group, and no
empty state. The current locale shows a check mark and is the one
`aria-selected="true"` option. Options are at least 44px tall and take focus
themselves: Tab reaches the current locale, the arrow keys, Home, and End move
between options, and Enter or Space selects. With `autofocus`, and whenever the
dialog opens, focus lands on the current locale. The desktop popover is a
compact menu (`w-56`, 14rem) on every site.

Desktop opens the picker in a header popover. Mobile opens the picker in a modal
dialog from either a header language button next to the settings button (which
closes an open settings panel) or the settings row; choosing a language closes
only the dialog, so a settings panel opened from the row stays open with the new
language in the row. The dialog reports its native `close` event through
`onclose`, and the host then focuses the control that opened it explicitly
(Safari does not focus a tapped button, so native focus restoration is not
enough). Each layout renders the dialog outside the
`sm:hidden` settings subtree, so an open dialog stays visible and usable when
the viewport grows past the `sm` breakpoint (for example on rotation); focus
then falls back to a visible settings trigger. The desktop language
popover of every site sets `autofocus`.
The list's accessible name and the dialog title use
`shared.settings.interfaceLanguage`; the dialog's close button uses
`shared.action.close`.

Current English source dictionaries remain the local fallback; add translations
through the workflow below. No UI locale is right-to-left, so every site sets
`dir="ltr"` with the document language (`getUiLocaleDirection`).

## Translation PR Flow

1. English source strings added/changed in `packages/i18n-source/<site>/*.json`.
2. `i18n-sync.yml` bot pushes a sync PR to `Sekai-World/sekai-i18n-reborn` (branch `sync/content-site-i18n-source`).
3. Translation PRs add translations for those English keys in the supported locale directories.
4. Merge order does not matter — each locale PR is independent.

## Plural Forms

Use a plural when a number counts a noun ("3 comics", "Show all 12 ranks"). Leave
plain placeholders where the number is not counting a noun, such as
`View all ({count})`, `Target: {count}`, `×{quantity}`, `EXP +{count}`, or
`Page {page} of {total}`.

- Write the plural as one ICU message in the existing key, with `#` for the
  number inside each branch, for example
  `"comic.count": "{count, plural, one {# comic} other {# comics}}"`. A message
  can hold several plurals and plain `{name}` placeholders.
- Never split forms into suffix keys such as `.one` / `.other` or `…One`: the
  translation repository requires every locale to carry exactly the English key
  set, and translators add the categories their language needs (`few`, `many`,
  and so on) inside the one message.
- Inside a plural, write the count as `#`, never `{count}`: a `{count}` written
  inside an ICU message is not grouped for the locale ("1234" instead of
  "1,234").
- Inside a plural, an apostrophe directly before `#`, `{`, `}`, `<`, or `>`
  starts an ICU quote and breaks the message. Translators write `’`
  (typographic apostrophe) or `''` there instead, for example
  `jusqu’# missions` or `jusqu''# missions`.
- Keep the key name when a string becomes a plural; only the value changes.
  Existing plain translations such as `"{count}件"` stay valid and still render.
- Render these keys with the formatted translator `tf(key, values)`, from
  `createStreamedTranslator(...).tf` or `createI18nFormatter(locale, t)` in each
  app's `src/lib/i18n/formatter.ts`. Pass the raw number, not a preformatted
  string: `#` and plain number values are formatted for the locale. A component
  that takes a count label takes a function such as `(count) => tf(key, { count })`.
- A translation that does not parse or format falls back to the app's bundled
  English source for that key; if that fails too, the plural is reduced to plain
  text, so ICU syntax never reaches the page.
- `pnpm i18n:check` fails when a source plural or select does not parse, has no
  `other` branch, or writes its own argument as `{count}` inside a branch, and it
  checks the keys passed to `tf(...)`.

### Migrating legacy `…One` keys

`characterMissionGoalCount`, `characterUnitMemberCount`, `honor.titleCount`,
`honor.groupTotal`, `mission.totalCount`, and `mission.levelCount` used to keep
their singular in a separate `…One` key. Before a release that ships the plural
source strings, apply the migration to the source-sync PR branch in
`sekai-i18n-reborn`; otherwise those locales show "1 missions" and the
translation repository rejects the leftover keys:

```bash
node scripts/i18n/migrate-plural-one-keys.mjs --target ../sekai-i18n-reborn --dry-run
node scripts/i18n/migrate-plural-one-keys.mjs --target ../sekai-i18n-reborn
```

For each locale it merges the `…One` text into the main key as
`{count, plural, one {…} other {…}}` (`=1` when the singular has no number to
substitute) and deletes the `…One` key. Locales with only an `other` form
(Japanese, Korean, Chinese, and others) and pairs whose texts match keep the
plain main text. The script is idempotent and validates its output.

## Shared Catalogue

`packages/i18n-source/shared/shared.json` holds strings that mean the same in
every site, so translators translate them once. It syncs to
`<locale>/shared/shared.json` in `sekai-i18n-reborn`.

All three sites load it as the `shared` namespace: each `runtime.ts` maps it to
the remote path `shared/shared` (never under the site prefix), it is first in
every namespace list (the root layout namespaces in tools-site and media-lab-site,
`getRouteI18nNamespaces` in content-site), so it joins the existing parallel
fetch on every route, and its bundled English is always part of the local
fallback (`getLocalI18nMessages`) and of the formatter fallback. content-site
also merges it in `setI18nLocale` and `tCommon`. English always comes from
the local source like every other namespace. Use the
`shared.*` keys directly in app code; ui-shell stays prop-driven, so apps pass
the shared strings in.

- **What goes in**: a string with the same meaning in two or more sites, such as
  shell and sidebar labels, the language picker, theme names, common actions
  (Close, Retry), statuses (Not available), game terms (Character, Rarity, event
  types), and time units. Merge by meaning, not by equal English: site titles,
  error-page texts, region names, and tab, category, or mode names that share
  their English with a field label stay per site.
- **Naming**: every key starts with `shared.` and then a group:
  `shared.shell.*`, `shared.settings.*`, `shared.theme.*`, `shared.action.*`,
  `shared.status.*`, `shared.game.*`, or `shared.time.*`. App keys must never
  start with `shared.`.
- **Key map**: `scripts/i18n/shared-key-map.mjs` lists, for each shared key, the
  per-site keys it replaces, in the order the migration prefers their
  translations: content-site, tools-site, media-lab-site, except that the time
  units put the tracker's duration form first and a reworded key puts the site
  whose English it kept first. Every old key must have exactly the shared
  English, unless the shared key is in `rewordedSharedKeys` in the same module.
  A shared key added after the migration replaced no per-site key and maps to
  `[]`. Before step 4 below, every locale needs it in `shared/shared.json`: run
  `migrate-shared-keys.mjs` in copy mode in the translation repository (it
  writes the English where nothing is translated) or let Weblate backfill it,
  because `--delete-old` refuses while any locale lacks a key of
  `en/shared/shared.json` (`findIncompleteLocales`).
  `shared.settings.allLanguages`, `noMatchingLanguage`, `searchLanguages`,
  `searchLanguagesPlaceholder`, and `suggestedLanguages` (the language picker no
  longer searches) and the old palette names `shared.theme.default`,
  `shared.theme.mint`, and `shared.theme.sakura` are retired from the UI but
  stay in `shared.json` and the map until step 4 has run, since `--delete-old`
  builds its delete list from the map.
  A retired key that replaced no per-site key, such as the former
  `searchLanguagesHint`, is removed at once.
- **Allowlist**: `scripts/i18n/shared-allowlist.json` lists app strings that
  share an English value with a shared key but mean something else, such as
  the automatic recommender mode against the automatic theme, or the Character
  category tab against the Character field label. Each entry names the site,
  namespace, and key and gives a short reason.

`pnpm i18n:check` runs `scripts/i18n/shared-source.mjs check`, which fails when
an app key starts with `shared.`, when `shared.json` and the key map disagree
(a key missing from either),
when an old key in the map is mapped twice or is still in the viewer source,
when a shared message is not valid ICU, or when an app string repeats a shared
English value without being mapped or allowlisted (`EQUAL_VALUE_IS_ERROR`).
The per-site checks (`<site>-source.mjs check`) also fail when app code uses a
`shared.*` key that `shared.json` lacks. The key map stays as the migration
record for the translation repository after the old keys left the viewer
source.

### Rollout

1. **Viewer** (done): add the shared source, sync target, check, key map, and
   migration script.
2. **Translations** (done): one PR. The source sync alone adds
   `en/shared/shared.json` and fails the validator with a missing
   `shared/shared.json` in the 28 other locales, so run the migration in copy mode on the source-sync PR branch and
   merge both together:

   ```bash
   node scripts/i18n/migrate-shared-keys.mjs --target ../sekai-i18n-reborn --dry-run
   node scripts/i18n/migrate-shared-keys.mjs --target ../sekai-i18n-reborn
   ```

   For each locale and shared key it takes the first translated old key in map
   order (an old value equal to its own English counts as untranslated), skips
   values whose placeholder names differ from the shared English, and writes the
   shared English when nothing is translated. It keeps an existing translated
   shared value, prints every conflict with all candidates and the winner, warns
   about shared keys that `en` no longer has, and checks every locale before
   writing anything. `--overrides <json>` picks winners explicitly, as
   `{ "<locale>": { "<shared key>": "<site>/<namespace>:<old key>" } }`.

   In the translation repository, `python3 scripts/validate_dictionaries.py`
   compares every locale with `en/`. To validate against this repository's
   source instead, pass every site, the shared catalogue included:

   ```bash
   python3 scripts/validate_dictionaries.py \
     --source-dir <viewer>/packages/i18n-source/content-site \
     --site-source-dir tools-site=<viewer>/packages/i18n-source/tools-site \
     --site-source-dir media-lab-site=<viewer>/packages/i18n-source/media-lab-site \
     --site-source-dir shared=<viewer>/packages/i18n-source/shared
   ```

3. **Viewer** (done): the apps load the `shared` namespace, use the shared
   keys, and no longer have the old source keys; `EQUAL_VALUE_IS_ERROR` is on.
   Old keys stay in the translation repository, so deployed older versions keep
   working.
4. **Translations** (remaining): one release after step 3, once the viewer
   release that reads the shared keys has replaced the previous release on all
   three sites, remove the old keys in every locale with a pruning source sync
   plus `migrate-shared-keys.mjs --delete-old --released`. The source check
   below already passes once step 3 merges, so `--released` is the explicit
   confirmation of that release gate; without it the script refuses. It also
   refuses while this repository's source still has a mapped key, while a
   locale lacks a complete `shared/shared.json`, and, unless `--force`, while a
   translated old value would be lost because its shared value is still
   English. Do not edit the old keys between steps 2 and 4.

## Lessons Learned

### Server-localized terminology is critical

Different PJSK servers use different localized terms for the same concept.
Translations MUST use the official server term, not a literal translation
from Japanese or a term borrowed from another game.

**Critical example**: CN server uses 扭蛋 (niǔdàn) for gacha, NOT 祈愿 (qíyuàn).
"祈愿" is the Genshin Impact gacha term; using it in PJSK CN context is wrong.

Verify terminology from: official game site, 百度贴吧, Moesekai, Fandom wiki
for the specific server region.

### Canonical terminology table

See the workspace-root `docs/game-data-knowledge/regions-and-locales.md` →
"各服官方用语照" section for the confirmed JP/CN/TW/EN term mapping table.

### Bulk replace workflow

When a terminology error is discovered across many keys:

1. `grep -rn` to find all affected occurrences across all locale files.
2. Use `replaceAll` edits on each affected file.
3. Verify no occurrences remain with a second `grep`.
4. Check for related issues (e.g., leading spaces in SIDE STORY strings were
   found during the same pass).

### SIDE STORY label formatting

`cardEpisodesTitle` and `episodeBonusLabel` should NOT have leading spaces
before "SIDE STORY". The English source has no leading space; translations
must match.

## Namespace Files

`pnpm i18n:sync` copies every `*.json` file of every site, and `pnpm i18n:check`
covers every `*.json` file in `packages/i18n-source/content-site/`. The
`tools-site` and `media-lab-site` checks use the namespace lists in their own
`scripts/i18n/<site>-source.mjs`. When adding a namespace, also map its
routes and components in `namespaceByRoutePattern` in
`scripts/i18n/content-site-source.mjs`; unmapped files are checked against
`common.json`.

- `card.json` — card detail page strings
- `gacha.json` — gacha list/detail/simulator strings
- `common.json` — navigation, settings, shared labels
- `server.json` — server-side error/status messages
- `event.json` — event list/detail strings
- `music.json` — music list/detail strings
