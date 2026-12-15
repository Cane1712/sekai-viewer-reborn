# @platform/image-composer

## 0.1.0

### Minor Changes

- 35942d6: Content-site can serve each framed card thumbnail as one composed WebP picture from `/img/`, with long cache headers and an optional Referer allow list; `PUBLIC_COMPOSED_CARD_THUMBNAILS` turns it on and is off by default, so thumbnails look and load as before. The card frames and icons now come from the new `@platform/image-composer` package.
