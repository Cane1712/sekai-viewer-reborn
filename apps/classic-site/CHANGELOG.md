# @apps/classic-site

## 0.1.1

### Patch Changes

- 35942d6: Content-site can serve each framed card thumbnail as one composed WebP picture from `/img/`, with long cache headers and an optional Referer allow list; `PUBLIC_COMPOSED_CARD_THUMBNAILS` turns it on and is off by default, so thumbnails look and load as before. The card frames and icons now come from the new `@platform/image-composer` package.
- Updated dependencies [35942d6]
  - @platform/ui-shell@0.15.0

## 0.1.0

### Minor Changes

- 6ae709c: Add the classic site: the original viewer's interface as one app of its own (`@apps/classic-site`, meant for old.sekai.best), built over the content, tools and media-lab sites' code. It leaves out the original's Strapi features (announcements, comments and the supporter list). A Classic | Reborn switch in the top bar opens the same page on the other site; it only appears where the other site's address is configured.

### Patch Changes

- Updated dependencies [8eef84d]
- Updated dependencies [6d8949b]
- Updated dependencies [6ae709c]
- Updated dependencies [ebbb6ce]
- Updated dependencies [a5bb0fd]
- Updated dependencies [913d7a7]
  - @platform/ui-shell@0.14.0
  - @platform/ui-tokens@0.6.0
  - @platform/i18n-source@0.5.7
  - @platform/ui-classic@0.1.0
