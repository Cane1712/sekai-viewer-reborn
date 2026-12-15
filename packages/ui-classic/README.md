# @platform/ui-classic

The look of the original Sekai Viewer (MUI v5 with the classic theme) as plain CSS classes and
Svelte 5 components. The classic projects of the three apps (`apps/<app>/classic/`) share it.
Nothing in a Reborn app imports this package; `scripts/classic/check-boundary.mjs` fails if a
file outside the classic folders does.

How a classic page is put together and where its files go is in `docs/classic-skin/README.md`
(section "Adding or changing a classic page"). This file is the reference for the kit itself.

## Entry points

| Import                                           | What it holds                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `@platform/ui-classic`                           | Components, the nav model, the shell state helpers, snackbars, icons, helpers        |
| `@platform/ui-classic/nav`                       | The nav model alone (`src/nav.ts`)                                                   |
| `@platform/ui-classic/icons`                     | `classicIcons` and `classicIcon` (`src/icons.ts`)                                    |
| `@platform/ui-classic/paths`                     | Base path and Reborn address helpers (`src/paths.ts`)                                |
| `@platform/ui-classic/content-translation`       | Content translation modes, sources and lookups (`src/content-translation.ts`)        |
| `@platform/ui-classic/content-translation-state` | `createContentTranslation`, the browser loader (`src/content-translation.svelte.ts`) |
| `@platform/ui-classic/llm-endpoint`              | Where a visitor's LLM API key may be sent (`src/llm-endpoint.ts`)                    |
| `@platform/ui-classic/server/reborn-load`        | Runs a Reborn `load` for a classic route; server only                                |
| `@platform/ui-classic/server/swr-cache`          | A stale-while-revalidate cache factory for server data; server only                  |
| `@platform/ui-classic/classic.css`               | Tokens, `cv-` classes and the bundled Roboto font; import once per app               |
| `src/vite/classic-build.ts` (file path)          | Vite helpers for the classic `vite.config.ts` files; not a package export            |

Each classic project imports the stylesheet in its `src/app.css`, after Tailwind and the shared
`@platform/ui-shell` styles, and sets Tailwind's breakpoints to MUI's (`sm` 600px, `md` 900px,
`lg` 1200px, `xl` 1536px) in `@theme`, so `md:` means what classic's `theme.breakpoints` meant.

Package scripts: `test` (vitest, jsdom), `lint`, `check` (svelte-check). `pnpm classic:verify`
from the repository root runs the kit's `test` with the boundary, route and app checks.

## Design tokens

`classic.css` defines the tokens as CSS variables on `:root` (and on `.cv-light`). Use them for
anything the classes do not cover.

| Group      | Variables                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Palette    | `--cv-primary`, `--cv-secondary`, `--cv-success`, `--cv-error`, `--cv-warning`, `--cv-info`, each with `-light`, `-dark`, `-contrast`                                                                                    |
| Greys      | `--cv-grey-50` to `--cv-grey-900`, `--cv-grey-a100`                                                                                                                                                                      |
| Text       | `--cv-text-primary`, `--cv-text-secondary`, `--cv-text-disabled`, `--cv-divider`                                                                                                                                         |
| Surfaces   | `--cv-bg-default`, `--cv-bg-paper`, `--cv-app-bar-bg`, `--cv-app-bar-color`, `--cv-overlay-N` (dark paper lightening by elevation)                                                                                       |
| Actions    | `--cv-action-active`, `-hover`, `-selected`, `-disabled`, `-disabled-bg`, `-focus`; `--cv-hover-opacity`, `--cv-selected-opacity`, `--cv-focus-opacity`                                                                  |
| Components | `--cv-input-border`, `--cv-chip-outline`, `--cv-table-border`, `--cv-avatar-bg`, `--cv-skeleton`, `--cv-tooltip-bg`, `--cv-snackbar-bg`, `--cv-switch-*`, `--cv-linear-track-*`, `--cv-alert-<severity>-color` and `-bg` |
| Shadows    | `--cv-shadow-N` for N in 0, 1, 2, 3, 4, 6, 8, 12, 16, 24                                                                                                                                                                 |
| Motion     | `--cv-ease`, `--cv-ease-out`, `--cv-ease-in`, `--cv-ease-sharp`                                                                                                                                                          |
| Layout     | `--cv-spacing` 8px, `--cv-radius` 4px, `--cv-font-family`, `--cv-drawer-width` 240px, `--cv-drawer-rail-width` 73px, `--cv-toolbar-height` (56, 64 or 48px by viewport)                                                  |
| Stacking   | `--cv-z-fab`, `--cv-z-app-bar`, `--cv-z-drawer`, `--cv-z-modal`, `--cv-z-snackbar`, `--cv-z-tooltip` (MUI's 1050 to 1500)                                                                                                |

The font stack starts with Roboto, served from `src/fonts/` (Apache-2.0, see
`src/fonts/README.txt`).

## Dark mode and low motion

The tokens switch under `:root.dark` (and inside any `.dark` element that is not `.cv-light`) to
MUI's dark palette: background `#121212`, white text, paper lightened by elevation through the
`--cv-overlay-N` gradients, app bar `#272727`. `.cv-light` forces the light tokens inside a dark
subtree. Tailwind's `dark:` variant follows the same class (each classic `app.css` declares
`@custom-variant dark`), so pages written against the tokens and classes need no dark-specific
code.

The `.dark` class is set before first paint by the inline script in each classic `app.html`, from
the shared `sekai_theme_mode` cookie, else the app's older localStorage key; `auto` follows
`prefers-color-scheme`. The server render is the same for every visitor.

`:root[data-low-motion]` shortens every `cv-` transition and stops skeleton animations, as does
`prefers-reduced-motion`.

## Classes

All classes carry the `cv-` prefix and follow BEM: a block (`cv-button`), modifiers with `--`
(`cv-button--contained cv-button--small`), parts with `__` (`cv-card-header__title`). Component
classes sit in `@layer components` and the baseline in `@layer base`, so a Tailwind utility on the
same element wins. Values are MUI v5 defaults with the classic theme.

Typography and helpers:

| Class                                                                                             | Notes                                   |
| ------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `cv-h1` to `cv-h6`, `cv-subtitle1/2`, `cv-body1/2`, `cv-caption`, `cv-overline`, `cv-button-text` | Typography variants                     |
| `cv-typography`, `cv-paragraph`, `cv-gutter-bottom`, `cv-no-wrap`                                 | Typography props                        |
| `cv-bold`, `cv-medium`                                                                            | Font weight                             |
| `cv-text-primary`, `cv-text-secondary`, `cv-text-disabled`, `cv-color-<palette>`                  | Text colour                             |
| `cv-baseline`                                                                                     | CssBaseline on `<html>` (`@layer base`) |
| `cv-visually-hidden`                                                                              | Kept for screen readers only            |
| `cv-elevation-N` (N in 0, 1, 2, 3, 4, 6, 8, 12, 16, 24)                                           | Shadow and dark-mode overlay            |

Layout and surfaces:

| Block                                                       | Modifiers and parts                                                                         | MUI                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `cv-container`                                              | `--xs` to `--xl`, `--fluid`, `--no-gutters`                                                 | Container                                             |
| `cv-stack`                                                  | `--row`                                                                                     | Stack                                                 |
| `cv-paper`                                                  | `--outlined`, `--square`                                                                    | Paper (default elevation 1: add `cv-elevation-1`)     |
| `cv-card`                                                   | `--outlined`                                                                                | Card                                                  |
| `cv-card-header`                                            | `__avatar`, `__content`, `__title`, `__subheader`, `__action`                               | CardHeader                                            |
| `cv-card-media`, `cv-card-media-img`                        | `cv-card-media-img--contain`                                                                | CardMedia; classic's CardMediaCardImg                 |
| `cv-card-content`, `cv-card-actions`, `cv-card-action-area` |                                                                                             | CardContent, CardActions, CardActionArea              |
| `cv-divider`                                                | `--inset`, `--middle`, `--text`, `--vertical`                                               | Divider                                               |
| `cv-image-list`, `cv-image-list-item`                       | `cv-image-list--masonry`                                                                    | ImageList                                             |
| `cv-image-list-item-bar`                                    | `__title`, `__subtitle`                                                                     | ImageListItemBar                                      |
| `cv-page-header`                                            |                                                                                             | classic's TypographyHeader; put it on the page's `h1` |
| `cv-container-content`                                      |                                                                                             | classic's ContainerContent                            |
| `cv-paper-container`                                        |                                                                                             | classic's PaperContainer                              |
| `cv-grid-out`                                               | rows `cv-grid-out-row` with `cv-grid-out-label`, `cv-grid-out-value`; `cv-grid-out-divider` | classic's GridOut label/value column                  |

Inputs and actions:

| Block                                        | Modifiers and parts                                                                                                                                                                                  | MUI                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `cv-button`                                  | `--outlined`, `--contained`, `--<palette>`, `--inherit`, `--small`, `--large`, `--full-width`, `__start-icon`, `__end-icon`                                                                          | Button                                    |
| `cv-button-group`                            |                                                                                                                                                                                                      | ButtonGroup                               |
| `cv-icon-button`                             | `--<palette>`, `--inherit`, `--small`, `--large`, `--edge-start`, `--edge-end`                                                                                                                       | IconButton                                |
| `cv-fab`                                     | `--primary`, `--secondary`, `--small`, `--medium`, `--extended`                                                                                                                                      | Fab                                       |
| `cv-toggle-button-group`, `cv-toggle-button` | group `--vertical`, `--full-width`; button `--primary`, `--secondary`, `--small`, `--large`, `--selected` (or `aria-pressed="true"`)                                                                 | ToggleButtonGroup                         |
| `cv-chip`                                    | `--<palette>`, `--outlined`, `--small`, `--clickable`, `--selected` (or `aria-pressed`), `__avatar`, `__icon`, `__label`, `__delete`                                                                 | Chip                                      |
| `cv-chip-difficulty`                         | `--easy`, `--normal`, `--hard`, `--expert`, `--master`, `--append`, `--medium`                                                                                                                       | classic's ChipDifficulty (with `cv-chip`) |
| `cv-text-field`, `cv-input`                  | field `--full-width`; input `--small`, `--standard`, `--shrink`, `--error`, `--disabled`, `--full-width`, `--adorned-start`, `--adorned-end`, `--no-label`, `--hidden-label`, `__input`, `__outline` | TextField (rendered by `TextField`)       |
| `cv-input-label`, `cv-input-adornment`       | adornment `--start`, `--end`                                                                                                                                                                         | InputLabel, InputAdornment                |
| `cv-select`                                  | `__icon`, `__option`, `__option-icon`, `__option-image`                                                                                                                                              | Select (rendered by `Select`)             |
| `cv-autocomplete`                            | `__listbox`, `__actions`, `__clear`, `__popup-indicator`, `__no-options`                                                                                                                             | Autocomplete (rendered by the component)  |
| `cv-checkbox`, `cv-radio`, `cv-switch`       | `--secondary`, `--small`; switch `__track`, `__thumb`                                                                                                                                                | Checkbox, Radio, Switch                   |
| `cv-slider`                                  | `--secondary`, `--small`                                                                                                                                                                             | Slider (on a range input)                 |
| `cv-form-control`                            | `--full-width`, `--margin-dense`, `--margin-normal`                                                                                                                                                  | FormControl                               |
| `cv-form-control-label`                      | `--start`, `--top`, `--disabled`                                                                                                                                                                     | FormControlLabel                          |
| `cv-form-group`, `cv-form-label`             | group `--row`                                                                                                                                                                                        | FormGroup, FormLabel                      |
| `cv-helper-text`                             | `--error`                                                                                                                                                                                            | FormHelperText                            |
| `cv-icon-selected`, `cv-icon-not-selected`   |                                                                                                                                                                                                      | classic's filter icon buttons             |

`cv-checkbox`, `cv-radio` and `cv-switch` go on a wrapper span around a real input
(`<span class="cv-radio"><input type="radio" /></span>`); the round target and the ring are drawn
by `.cv-radio > input`, so a class on the bare input renders a native control.

Lists, tables and navigation:

| Block                                      | Modifiers and parts                                                                                                                                                                                  | MUI                                                                                                                                |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `cv-list`                                  | `--dense`, `--plain`                                                                                                                                                                                 | List                                                                                                                               |
| `cv-list-item`                             | `--dense`, `--divider`                                                                                                                                                                               | ListItem                                                                                                                           |
| `cv-list-item-button`                      | `--dense`, `--selected` (or `aria-current` / `aria-selected`)                                                                                                                                        | ListItemButton                                                                                                                     |
| `cv-list-item-icon`, `cv-list-item-avatar` |                                                                                                                                                                                                      | ListItemIcon, ListItemAvatar                                                                                                       |
| `cv-list-item-text`                        | `--inset`, `--multiline`, `__primary`, `__secondary`                                                                                                                                                 | ListItemText                                                                                                                       |
| `cv-list-subheader`                        | `--inset`                                                                                                                                                                                            | ListSubheader                                                                                                                      |
| `cv-table-container`, `cv-table`           | table `--small`, `--hover`, `--striped`, `--sticky-header`                                                                                                                                           | TableContainer, Table                                                                                                              |
| `cv-cell`                                  | `--right`, `--center`, `--checkbox`, `--no-border`                                                                                                                                                   | TableCell `align` and `padding`                                                                                                    |
| `cv-table-sort-label`                      | `--active`, `__icon`, `__icon--desc` (set `aria-sort` on the `th`)                                                                                                                                   | TableSortLabel                                                                                                                     |
| `cv-table-pagination`                      | `__label`                                                                                                                                                                                            | TablePagination                                                                                                                    |
| `cv-data-grid`                             | on a `cv-table-container`                                                                                                                                                                            | DataGrid borders and row heights                                                                                                   |
| `cv-tabs`, `cv-tab`                        | tabs `--scrollable`, `--full-width`, `--centered`, `--divider`, `--secondary`, `--inherit`, `__list`, `__scroller`, `__indicator`, `__scroll-button`; tab `--selected`, `--icon-top`, `--icon-start` | Tabs, Tab (rendered by `Tabs`)                                                                                                     |
| `cv-tab-panel`, `cv-tab-panel-padding`     |                                                                                                                                                                                                      | TabPanel 24px padding; classic's 1% top gap                                                                                        |
| `cv-pagination`, `cv-pagination-item`      | `--primary`, `--secondary`, `--outlined`, `--small`; item `--ellipsis`                                                                                                                               | Pagination                                                                                                                         |
| `cv-breadcrumbs`                           | on `nav > ol > li`                                                                                                                                                                                   | Breadcrumbs                                                                                                                        |
| `cv-link`, `cv-link-plain`, `cv-anchor`    | `cv-link--primary`                                                                                                                                                                                   | classic's LinkNoDecoration (underline on hover), LinkNoDecorationAlsoHover (never underlined), MUI Link with its default underline |
| `cv-stepper`, `cv-step`                    | `ol.cv-stepper > li.cv-step` with `data-state` active, completed or pending; parts `__label`, `__icon`, `__text`, `__content`                                                                        | vertical Stepper                                                                                                                   |
| `cv-accordion`                             | `--expanded`, `--outlined`; `cv-accordion-summary` (`__content`, `__icon`), `cv-accordion-details`                                                                                                   | Accordion (rendered by `Accordion`)                                                                                                |
| `cv-collapse`, `cv-infinite-scroll`        |                                                                                                                                                                                                      | rendered by `Collapse`, `InfiniteScroll`                                                                                           |

Feedback and overlays:

| Block                                        | Modifiers and parts                                                                                                                                                    | MUI                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `cv-alert`                                   | `--success`, `--info`, `--warning`, `--error`, `--filled`, `--outlined`, `__icon`, `__message`, `__title`, `__action`                                                  | Alert                                     |
| `cv-linear-progress`                         | `--indeterminate` (two `__bar` children), `--secondary`                                                                                                                | LinearProgress                            |
| `cv-circular-progress`                       | `--determinate`, `--secondary`, `--inherit`; an `svg viewBox="22 22 44 44"` with one circle                                                                            | CircularProgress                          |
| `cv-skeleton`, `cv-svg-skeleton`             | `--text`, `--rectangular`, `--rounded`, `--circular`                                                                                                                   | Skeleton; classic's SvgSkeleton           |
| `cv-avatar`                                  | `--small`, `--large`, `--rounded`, `--square`                                                                                                                          | Avatar                                    |
| `cv-badge`                                   | `--dot`, `__badge` (`--dot`, `--secondary`, `--error`, `--invisible`)                                                                                                  | Badge                                     |
| `cv-spoiler-cover`                           | `--mosaic`, `--revealed`                                                                                                                                               | cover over an unreleased list card        |
| `cv-dialog`                                  | `--xs` to `--xl`, `--full-width`, `--full-screen`, `__container`; `cv-dialog-title`, `cv-dialog-content` (`--dividers`), `cv-dialog-content-text`, `cv-dialog-actions` | Dialog (rendered by `Dialog`)             |
| `cv-modal`, `cv-backdrop`                    | `cv-backdrop--invisible`                                                                                                                                               | Modal, Backdrop                           |
| `cv-menu`, `cv-menu-item`, `cv-menu-divider` | menu `--dense`; item `--selected`, `--active`, `--dense`                                                                                                               | Menu, MenuItem (frame rendered by `Menu`) |
| `cv-popover`                                 | `__paper`                                                                                                                                                              | Popover (rendered by `Popover`)           |
| `cv-tooltip`, `cv-tooltip-anchor`            |                                                                                                                                                                        | Tooltip (rendered by `Tooltip`)           |
| `cv-snackbar`, `cv-snackbar-stack`           | `--success`, `--info`, `--warning`, `--error`, `__icon`, `__message`, `__action`                                                                                       | notistack (rendered by `SnackbarHost`)    |
| `cv-image-viewer`                            | `__stage`, `__image`, `__bar`, `__caption`, `__close`, `__nav` (`--prev`, `--next`)                                                                                    | classic's react-viewer (`ImageViewer`)    |
| `cv-error-page`                              | `__path`, `__hint`, `__actions`                                                                                                                                        | rendered by `ErrorPage`                   |

Shell internals, used by `ClassicShell` only: `cv-shell` (`--rail` and its `__*` parts),
`cv-app-bar` (`--default`, `--static`, `--sticky`), `cv-toolbar` (`--dense`, `--disable-gutters`),
`cv-drawer-paper` (`--docked`, `--open`, `--temporary`). `Countdown` and `SkinToggle` keep their
styles in the component (`cv-countdown__*`, `cv-skin-toggle`).

## Components

All are Svelte 5 and render on the server without touching `window`; ids come from `$props.id()`.
Overlays (`Dialog`, `Popover`, `Select` and `Autocomplete` lists, `Tooltip`, `ImageViewer`, the
shell's menus) move to `document.body` through the `portal` action. Tab in a `Select` list or a
menu closes it and returns focus to the element that opened it before the browser moves on.
Defaults are given in parentheses; labels default to English.

| Component            | Main props                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ClassicShell`       | See below.                                                                                                                                                                                                                                                                                                                                                         |
| `SkinToggle`         | `rebornHref` (`null` renders nothing), `labels` (`group`, `classic`, `reborn`), `class`. The Reborn segment is a full-page link.                                                                                                                                                                                                                                   |
| `ErrorPage`          | `status`, `path`, `homeHref`, `retryHref`, `supportHref?`, `labels?`. A 4xx reads as not found; a 5xx adds retry, a try-later hint and the support link.                                                                                                                                                                                                           |
| `Tabs`               | `tabs: ClassicTab[]` (`{ value, label, icon?, disabled?, href?, content? }`), `value` (bindable), `onchange?`, `idPrefix`, `variant` ("standard", "scrollable", "fullWidth"), `centered`, `color`, `divider`, `iconStart`, `ariaLabel`.                                                                                                                            |
| `TabPanel`           | `idPrefix`, `value`, `selected`, `padding` ("mui" 24px, "classic" 1% top, "none"), `keepMounted`, `class`.                                                                                                                                                                                                                                                         |
| `Dialog`             | `open` (bindable), `onclose?`, `title?`, `ariaLabel?`, `maxWidth` ("sm"; "xs" to "xl" or false), `fullWidth`, `fullScreen`, `content` (true), `dividers`, `disableBackdropClose`, `initialFocus?`, snippet `actions`. Focus trap, Escape, scroll lock.                                                                                                             |
| `Popover`            | `open`, `anchor`, `onclose`, `anchorOrigin`, `transformOrigin` (`{ vertical, horizontal }`, top left), `marginThreshold` (16), `initialFocus?`. Outside press or Escape closes it.                                                                                                                                                                                 |
| `Tooltip`            | `title`, `placement` ("bottom"), `enterDelay` (100), `block`, children = the anchor. Hover, focus and long press.                                                                                                                                                                                                                                                  |
| `Select`             | `value` (bindable), `options: ClassicSelectOption[]` (`{ value, label, disabled?, icon?, images?, hideLabel? }`), `label`, `onchange?`, `name?` (adds a hidden input), `size`, `variant` ("outlined", "standard"), `notched` (true), `fullWidth`, `error`, `helperText?`, snippet `optionContent`.                                                                 |
| `Autocomplete`       | `value` (bindable, `string \| null`), `options` (`{ value, label, disabled? }`), `label`, `onchange?`, `size`, `fullWidth`, `hideLabel`, `placeholder?`, `limit` (200). Filters by label substring; typed text that matches no option leaves `value` alone. Keys pressed while an input method composes text are left to it.                                       |
| `TextField`          | Any input attribute, plus `value` (bindable), `label?`, `size`, `variant` ("outlined", "standard"), `fullWidth`, `error`, `helperText?`, `rows?` (textarea), snippets `startAdornment`, `endAdornment`, `margin`, `inputElement` (bindable). A given `aria-describedby` is kept and `helperText` added to it; `aria-invalid` is set by `error` or the given value. |
| `Checkbox`, `Switch` | `checked` (bindable), `label?` (Switch also takes a snippet), `ariaLabel?`, `onchange?(checked)`, `color`, `size`, `labelPlacement`, `disabled`, `name`, `id`; Checkbox adds `indeterminate`, `value`.                                                                                                                                                             |
| `Radio`              | `name`, `value`, `checked`, `label?` or children, `ariaLabel?`, `onchange?(value)`, `color`, `size`, `disabled`.                                                                                                                                                                                                                                                   |
| `RadioGroup`         | `label` (the legend), `name`, `options` (`{ value, label, lang?, disabled? }`), `value` (bindable), `onchange?`, `row` (true), `color`, snippet `optionLabel`.                                                                                                                                                                                                     |
| `Accordion`          | `expanded` (bindable), `title` or snippet `summary`, `onchange?`, `disabled`, `outlined`, `headingLevel` (3).                                                                                                                                                                                                                                                      |
| `Collapse`           | `open`, `unmountOnExit`, `duration` ("auto" is MUI's formula, or ms), `id?`, `role?`, `ariaLabelledby?`. Pair the trigger's `aria-controls` with `id`.                                                                                                                                                                                                             |
| `Pagination`         | `count`, `page` (bindable), `onchange?`, `hrefFor?` (renders links), `siblingCount` (1), `boundaryCount` (1), `showFirstButton`, `showLastButton`, `color`, `variant`, `size`, `labels?`.                                                                                                                                                                          |
| `InfiniteScroll`     | `onload` (async; the next call waits for it), `hasMore`, `loading?`, `rootMargin` ("600px 0px"), `onerror?`, snippets `loader`, `end`, `failed` (takes a `retry` function). A rejected `onload` calls `onerror` and pauses loading until the sentinel leaves the view and returns, or `retry` is called. Place it after the list.                                  |
| `ImageViewer`        | `open` (bindable), `images: ClassicViewerImage[]` (`{ src, alt, caption?, downloadHref?, openHref?, openLabel? }`), `index` (bindable), `onclose?`, `labels?`. Wheel, pinch, buttons and keys zoom; drag pans. With no image at `index` it closes.                                                                                                                 |
| `Countdown`          | `to` (Date or epoch ms), `labels?` (`day`, `hour`, `minute`, `second`), `ariaLabel?`, `onend?` (once per `to`, when the clock reaches it), children shown once `to` has passed. A new `to` restarts the clock.                                                                                                                                                     |

### ClassicShell

The app bar, the drawer (docked with an icon rail from `md`, swipeable below), the navigation
progress bar, a skip link, the scroll-to-top button and the snackbar host. Each classic root
layout renders it once:

```svelte
<ClassicShell
  {nav}
  version={data.siteVersion}
  settingsHref={resolve("/(classic)/settings")}
  bind:drawerOpen
  bind:collapsedSections
  sharedCookieDomain={PUBLIC_SHARED_COOKIE_DOMAIN}
  navigating={navigating.to !== null}
  regions={shellRegions}
  region={navRegion}
  onregionchange={changeRegion}
  labels={shellLabels}
>
  {#snippet toolbarExtra()}<SkinToggle {rebornHref} labels={skinLabels} />{/snippet}
  {#snippet beforeContent()}<!-- notices above the page -->{/snippet}
  {@render children()}
</ClassicShell>
```

Props: `nav` (from `buildClassicNav`), `version?` (shown after the title), `settingsHref`,
`drawerOpen` (bindable, true), `collapsedSections` (bindable), `sharedCookieDomain?` (see Shell
state), `navigating`, `regions`, `region`, `onregionchange`, `labels?` (`ClassicShellLabels`),
snippets `toolbarExtra`, `beforeContent`, `children`. The back button calls `history.back()`. The
shell's menus (`Menu`), progress bar, scroll-to-top button and snackbar host are internal
components and not exported.

- With `regions` (`{ value, label }[]`) and `onregionchange` set, the app bar shows an
  `mdi:earth` button that opens a menu of `menuitemradio` items with `region` checked; below `md`
  the items sit in the more-actions menu. Choosing another region calls `onregionchange(value)`;
  the layout saves the choice and navigates.
- Links with `crossApp` are rendered with `data-sveltekit-reload` and no preloading.
- In the icon rail, a nested item, which has no icon, shows the first character of its label.
- The temporary drawer closes when the window widens to the docked layout (900px), releasing
  its focus trap and scroll lock.
- Toggling the drawer or a section writes the shell cookies (see Shell state).
- It creates a `SnackbarQueue` and provides it to the tree; the page content starts after a
  toolbar spacer with the id `back-to-top-anchor`.

### Snackbars

`getSnackbars()`, called during component setup below `ClassicShell`, returns the shell's
`SnackbarQueue`. `enqueue(message, { variant?, autoHideDuration? (5000; null keeps it), action?
({ label, onClick }), closeLabel? })` returns an id for `close(id)`; `closeAll()` clears the queue.
At most three show at once; the oldest leaves first. Enqueue only from the browser.

### Helpers

- `classicIcon(name)` returns the kit's icon data for an `mdi:*` name and passes any other name
  through, so kit components never depend on an app's Iconify registry. `classicIcons` holds
  the data; each classic app registers it in its `#classic/icons/mdi.ts`. The kit holds:
  `account-circle`, `account-group`, `album`, `alert-circle-outline`, `alert-outline`,
  `arrow-all`, `arrow-left`, `arrow-up`, `aspect-ratio`, `bullhorn`, `calculator`,
  `calendar-text`, `chart-timeline-variant`, `check`, `check-circle-outline`,
  `chevron-double-left`, `chevron-double-right`, `chevron-down`, `chevron-left`,
  `chevron-right`, `chevron-up`, `clipboard-text`, `close`, `close-circle`, `cog`,
  `currency-usd-circle`, `dns`, `dots-vertical`, `download`, `earth`, `file-find-outline`,
  `fit-to-screen-outline`, `hanger`, `home`, `image-outline`, `inbox-arrow-down`,
  `information`, `information-outline`, `magnify-minus-outline`, `magnify-plus-outline`,
  `map-marker-account-outline`, `menu`, `menu-down`, `message-processing`, `minus`,
  `newspaper-variant-outline`, `open-in-new`, `page-first`, `page-last`, `playlist-music`,
  `sort-ascending`, `sort-descending`, `sticker-emoji`, `television-classic`, `update`. To add
  one, copy its entry from `@iconify-icons/mdi` into `src/icons.ts` and add it to this list.
- `portal` and `focusTrap` (`src/dom.ts`) are the browser-only actions the overlays use, for
  an app's own overlay.

## Navigation model (`nav.ts`)

The drawer is defined once, in four sections:

- community: home, announcement, gameNews;
- information: card, music, gacha, event, stamp, comic, character, mysekaiFixture, mission (title,
  livepass (disabled), character, normal, beginner, story, all), honor (bonds, others), live2d,
  chibi, costume, virtualLive;
- tools: assetViewer, musicMeta, musicRecommend, eventCalc, storyReader (text, live2d),
  eventTracker, eventAnalyzer;
- about: settings, support, about, updates.

Each item names the app that serves it and a path below that app's root. Content paths are
region routes such as `/cards/<region>`, `/missions/<region>?family=<family>` and
`/honors/<region>?honor_type=bonds`; the event tracker links `/tracker/<region>` with the first of
`jp`, `tw`, `en`, `kr` when the visitor's region has no tracker. Labels are the keys
`shared.nav.<id>`, `shared.nav.section.<section>` and `shared.nav.drawerTitle`.

- `buildClassicNav(options): ClassicNavSection[]`. Options: `t`, `region`, `contentBaseUrl`,
  `toolsBaseUrl`, `mediaLabBaseUrl` (no trailing slash; an empty string keeps the link
  root-relative), `currentUrl` (`pathname` and `searchParams.get`), `currentApp` ("content",
  "tools" or "mediaLab"; only that app's items can be active).
- `ClassicNavItem`: `{ id, label, icon?, href?, app?, crossApp?, active, disabled, children? }`.
  `crossApp` marks a link another app serves. A parent is active when a child is.
- Also exported: `classicMissionFamilies` (`title`, `character`, `normal`, `beginner` to the
  `family` query), `classicHonorTypes`, `classicNavLabelKeys` (every key the drawer reads).

How the three apps build it, in `classic/src/routes/(classic)/+layout.svelte`:

- All three pass their own base path (`base` from `#classic/paths.js`) as their own app's base,
  the other two apps' `PUBLIC_*_SITE_BASE_URL` (trimmed; unset gives root-relative links) as the
  others, and `currentUrl` with the base path removed (`stripBase`), as the model compares
  root-relative paths.
- content-site uses it as built. Its region is the route's `region` parameter, else the saved
  preferred region.
- tools-site passes the result through `addToolsHome` (`#classic/tools-nav.ts`), which puts an
  entry for the tools home page first in the tools section.
- media-lab-site passes it through `withMediaLabPages` (`#classic/media-lab-nav.ts`), which
  rewrites the media lab items to this build's paths and active rules.

## Shell state (`shell-state.ts`)

The drawer state is kept in two cookies with the same names in all three apps:
`sekai_drawer_open` (`"0"` when the desktop drawer is folded to the rail) and
`sekai_nav_collapsed` (comma-separated ids of collapsed sections). They are written with
`Path=/`, a one-year `Max-Age` and `SameSite=Lax`, and are host-only: apps on one host share
them, apps on sibling hosts do not. Given `sharedCookieDomain` (the app's normalised
`PUBLIC_SHARED_COOKIE_DOMAIN`), `ClassicShell` writes them with `Domain=<domain>` when the
page's host is that domain or under it, so sibling hosts share them too, and removes a host-only
cookie of the same name first; otherwise they stay host-only.

Pages are the same for every visitor, so **the server reads no cookies**: no classic
`+layout.server.ts` reads these, and the state is applied in the browser.

- Before first paint, the inline script of each classic `app.html` sets
  `data-cv-drawer-rail` on `<html>` when the saved state is folded (falling back to the app's
  older per-app cookie), so `classic.css` draws the rail at once. The script removes the mark
  after ten seconds in any case.
- On mount the layout calls `readDocumentShellState(<older per-app cookie name>)`, copies
  `drawerOpen` and `collapsedSections` into the shell's bindings, and calls
  `clearDrawerRailRootAttribute()`.
- `ClassicShell` writes the cookies when the visitor toggles the drawer or a section
  (`saveShellCookie` with `buildDrawerOpenCookie` or `buildCollapsedSectionsCookie`).

Exports: `readClassicShellState(cookies, legacyCollapsedCookieName?)` (the parser `readDocumentShellState`
uses; it takes any `{ get(name) }`), `readDocumentShellState`, `clearDrawerRailRootAttribute`,
`buildDrawerOpenCookie(open, domain?)`, `buildCollapsedSectionsCookie(collapsed, domain?)`. The
cookie names and the root attribute
are constants in `src/shell-state.ts`; keep the `app.html` scripts in step with them.

## Paths (`paths.ts`)

A classic build is served under a base path (`/classic`, another path, or `""` on its own host).
The helpers take it as an argument; each app's `#classic/paths.ts` binds them to its own `base`.

- `stripBase(pathname, base)` and `withBase(path, base)`: remove or add the base path; `/` and
  the base itself map to each other, and a path outside the base is kept.
- `toRebornPageRoutes(globKeys)`: Reborn's page route ids from a glob over its `+page.svelte`
  files, route groups dropped. `toRebornRouteId(routeId)` drops the groups of a classic route id.
- `matchesPageRoute(pathname, routes)`: whether a route serves the path. Segments are compared
  percent-decoded; one that does not decode matches nothing. Matchers are not evaluated.
- `buildRebornHref(rebornBaseUrl, location, rebornRoutes, base, classicOnlyRoutes?)`: the current
  page in the Reborn skin with its path, query and fragment as given, or Reborn's home for a page
  Reborn does not have or one in `classicOnlyRoutes`; `null` without a Reborn URL. Repeated
  slashes in the path are written as one, so the address stays on Reborn's origin even when
  Reborn is configured as `/`.
- `crossSiteHref(siteBaseUrl, path)`: another site's base URL and a path; unset stays
  root-relative.

## Server helpers (`server/`)

- `reborn-load.ts`: `toRebornEvent(event)` is a proxy of the classic event whose `route.id` is
  Reborn's; every other field (`params`, `url`, `cookies`, `locals`, `request`, `fetch`,
  `parent`, ...) is the classic event's own, and methods stay bound to it.
  `callRebornLoad<Data>(load, event)` calls a Reborn `load` with that proxy. `Data` (Reborn's
  generated `PageServerData`) is the caller's assertion, not checked against the load, and the
  event is not checked against the load's event type: the classic route must have the same
  params, and `parent()` returns the classic layouts' data.
  `rebornHandler(handler)` wraps a Reborn endpoint handler the same way, for a classic
  `+server.ts` (`export const GET: RequestHandler = rebornHandler(rebornGET)`), so Reborn's code
  that reads `event.route.id`, such as its cache policies, sees Reborn's route. With the route's
  `RequestHandler` annotation, a route parameter named differently in the two routes fails the
  type check. `withoutCookies(event)`, for a Reborn load whose saved setting the browser applies
  instead, gives a `cookies` that reads nothing and a copy of `request` without the `cookie`
  header. The event's `fetch` still sends the visitor's cookies to this site.
- `swr-cache.ts`: `createSwrCache<T>({ freshMs, staleMs, failureMs? (60000), maxEntries? (64),
isFailure?, now? })` returns `{ get(key, load), peek, delete, clear, size }`. A fresh entry is
  served as is, a stale one at once while one background load refreshes it; concurrent callers
  share one load. A failure keeps a usable previous value until it expires; without one, the failure is remembered
  for `failureMs` and `get` answers with it (the same rejection, or the value `isFailure`
  flagged) without loading. The least recently used entry leaves first. `delete(key)` and
  `clear()` also drop a load in flight: the next `get` starts a new one, and the old one's result
  answers its own callers without being stored. Each call makes its own cache, so nothing is
  shared between apps.

## Vite helpers (`src/vite/classic-build.ts`)

The three `apps/<app>/classic/vite.config.ts` files import this file by relative path, so Vite
bundles it with the config.

| Export                           | Purpose                                                                                                                                |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `readClassicBasePath(value)`     | Reads `CLASSIC_BASE_PATH`: unset is `/classic`, empty is the host root, else one or more path segments without trailing slash          |
| `readClassicAppDir(value)`       | Reads `CLASSIC_APP_DIR`: SvelteKit's asset folder (`_app` by default), so several builds can share a host                              |
| `routeKeyPlugin()`               | Resolves every `?route-key` import to one empty module, so `import.meta.glob` can list Reborn's pages without loading them             |
| `rebornStaticPlugin(options)`    | Serves the app's Reborn `static/` beside the classic one (dev middleware, copied into the build); a classic file of the same name wins |
| `ignoreClassicBuildOutput(root)` | A `server.watch.ignored` entry for `classic/build`, so a build beside a running dev server does not keep the watcher busy              |

## Content translation and the extra content names source

Game names (cards, songs, events and so on) render in the original language on the server. After
hydration the browser fills in the visitor's content translation from the community files
(`https://i18n-json.sekai.best/<language>/<namespace>.json`, `CONTENT_TRANSLATION_BASE_URL` in
`src/content-translation.ts`). content-site and tools-site also accept an optional second source.

`src/content-translation.ts` holds the parts without state: the modes, the language folders,
the extra file's address and parser, key reading and the line rules below.
`createContentTranslation(options)` in `src/content-translation.svelte.ts` is the browser
loader; each app's `classic/src/lib/content-translation.svelte.ts` makes its own instance and
re-exports its functions, and `content-translation.ts` beside it re-exports the kit module, so
pages import `#classic/content-translation*.js`. The options are what differs per app:
`fetcher` (`null` loads nothing, which the apps pass under vitest), `extraNamesBaseUrl()`,
`uiLocale()` (the root layout's `uiLocale`) and `modeCookie` (read and write of the
`sekai_content_trans_mode` cookie the two sites share; the mode is also kept in localStorage).
The media lab's story pages use the kit's helpers with a loader of their own
(`apps/media-lab-site/classic/src/lib/story/content-translation.svelte.ts`): community files
only, a name shown as soon as a file that has it loads, and the mode in localStorage alone.

- `PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL`, declared in each of the two apps' `classic/src/env.ts`:
  an absolute http(s) URL or a root-relative path such as `/names`. It is used as given and not
  put under the classic base path. Unset or empty, nothing is requested. It is consulted for
  every content namespace a page asks for, not only names.
- Files are `<base>/<language>/<namespace>.json`, with the community files' language folders
  (`en`, `ko`, `zh-TW`, `pt-BR` and so on) and namespaces (`card_prefix`, `music_titles`, ...),
  shaped `{ "first": { "<key>": "<name>" } | null, "last": { ... } | null }`. Keys are the
  community files' keys written flat (`"1.firstName"`).
- Per key, the browser uses the first of: the extra file's `first`, the community file of the
  visitor's language, the extra file's `last`, then the Japanese community file. An extra name
  counts only when it differs from the Japanese entry. `first` suits names that should win over
  the community translation, `last` names that should only fill its gaps.
- A 404, a malformed file or a failed request means no extra names for that pair. Each file is
  requested once per page session. Nothing is requested in the "original" mode, including a
  saved "original" before it applies after hydration. For Japanese only the Japanese community
  file is requested. A key shows its name once every source of its namespace has settled.
- An absolute URL on another host must send CORS headers that allow the site's origin; the
  classic projects set no Content-Security-Policy of their own.

`ContentTrans` (below) renders the result. In "both" mode a second line shows only when the
translation differs from the original after NFKC normalisation, collapsing whitespace and
trimming (`contentTransLines`, `contentTransText`).

## Content-site page scaffolding

`apps/content-site/classic/src/lib/components/classic/` holds the pieces content-site's list and
detail pages share. Import them from the files or from the barrel
`#classic/components/classic/index.js`. Their strings come from `createClassicLabels(t, tf)`
(`labels.ts`, the `classic.*` keys of the classic `common` namespace); pass the result as `labels`
to any piece that takes one.

Page frame:

- `ClassicPage`: document title, `h1.cv-page-header` and the first `cv-container-content` block
  (`title`, `documentTitle?`, `maxWidth` "lg" or "md", snippets `titleExtra`, `head`).
- `ClassicSection`: a further block with its own heading (`headingLevel` 1 to 3, default 2).
- `PaperBlock`: a titled `cv-paper-container` block.
- `GuideDialog`, `SiteGuideDialog`, `FilterGuideDialog`: step-by-step guides the visitor opens
  (the getting-started tour from Settings, and a list's filter guide).

Lists:

- `ListToolbar`: the row above a list, snippets `start` and `end`; with `search` it also holds the
  text search from `lg` up.
- `ViewModeToggle`, `SortToggle`, `SortSelectRow`: view mode (grid, agenda, comfy), sort order and
  sort key controls.
- `FilterToggleButton`, `FilterPanel`: the filter button (dot or count badge) and the collapsible
  panel it controls (`controls` = the panel's `id`).
- `FilterRow`, `ChipFilterRow`, `IconFilterRow`, `DateRangeFilterRow`: a caption-and-options row,
  and rows of chips, icon buttons or a date range.
- `FilterChip`, `FilterIconButton`: the single chip and icon button those rows use.
- `SearchField`: reports its text after a pause (500 ms) or on Enter; `list-search.svelte.ts`
  (`ListSearch`) shares one search between the toolbar and the filter panel.
- `FilterActions`: classic's Apply and Reset buttons. `ActiveFilterBar`: removable chips for the
  active filters.
- `ClassicListGrid`: the result grid with error and retry, placeholders, the end marker or
  `Pagination`; spread a list controller's `gridProps` into it.
- `CardPlaceholder`, `MediaCard`, `SpoilerCard`: the skeleton card, a link or button list card,
  and a card for an unreleased item (follows the mosaicked spoiler setting).
- `list-controller.svelte.ts`: `ClassicRemoteList` (pages from a `data` endpoint, first page
  from the loader) and `ClassicLocalList` (a whole list shown in steps of `pageSize`). Both follow
  the list mode and restore the list on Back through Reborn's `#lib/list-return.svelte.js`.
- `list-mode.svelte.ts` and `ListModeToggle`: the infinite scroll or pages setting, kept in
  localStorage (`content_site_list_mode`).
- `grid-size.ts`: MUI grid sizes per breakpoint to column counts. `filter-icons.ts`: option
  builders and image URLs for the character, unit, attribute and rarity filters.

Detail pages:

- `GridOut`, `DetailRow`, `TimeRow`: classic's label/value column, one row, and a row whose value
  is a date.
- `DateTimeText`: a time in UTC in the server render, in the visitor's zone after mount.
- `DetailImageTabs`, `ZoomImage`: the art strip (kit `Tabs` with one image each) and a single
  image, both opening the kit `ImageViewer`.
- `ContentTrans`: game text by the content translation mode (`original`, `contentKey?` as
  `namespace:key`, `translated?`, `values?`, `reserveSecondLine` for grid tiles).
- `CommentSection`, `UserChip`: read-only comments from `#classic/server/strapi-comments.ts`, and
  the avatar chip.
- `SpoilerTag`, `StatusChip`, `Countdown`: an unreleased marker, the upcoming, ongoing or ended
  status (decided in the browser), and the classic countdown.
- `CommonMaterialIcon`, `MaterialIcon`, `ResourceBox`, `DegreeImage`: reward items, training
  materials, the items of one reward box, and a title drawn as the game shows it.
- `AudioPlayButton`, `ClassicSlider`, `ColorPreview`, `LinkNoDecoration`, `RegionChipsRow`: an
  audio play button, MUI's Slider on a `cv-slider` input, a colour swatch, classic's plain link,
  and links to the same page in the other regions that have it.
- `time.ts`: `toTime`, `isUnreleased`, `formatClassicDateTime`, `countdownParts`.

tools-site and media-lab-site keep a few pieces of their own in the same folder of their classic
projects (`ClassicPage`, `ClassicSection`, and in tools-site `ContentTrans` and `PaperBlock`;
in media-lab-site `CircularProgress`) and otherwise use the kit directly.
