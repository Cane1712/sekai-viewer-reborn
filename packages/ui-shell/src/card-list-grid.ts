/**
 * Grid of `CardListTile`s: one column on phones, two from `sm`, three from `lg`,
 * four from `xl`. Shared so every card list lays its tiles out the same way.
 */
export const CARD_LIST_GRID_CLASS =
  "grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4";

// Layout of the `CardListTile` copy under the art, shared with the card lists' loading
// placeholders so both keep the same geometry. A placeholder line takes the text class
// and `h-lh`, so it is exactly one line of that text tall.

/** The copy block: the ID line (`LIST_CARD_ID_CLASS`), the title, then the meta row. */
export const CARD_LIST_TILE_COPY_CLASS = "card-body gap-1 p-2.5 sm:p-3";

/** The title: one truncated line. */
export const CARD_LIST_TILE_TITLE_CLASS = "truncate text-sm/snug font-semibold sm:text-base/snug";

/** The meta row: character avatar and name, then the unit badge. One 28px row. */
export const CARD_LIST_TILE_META_CLASS =
  "flex min-h-7 min-w-0 items-center gap-1.5 text-xs text-(--archive-text-muted)";

/** A placeholder for the meta row: one 28px bar. */
export const CARD_LIST_TILE_META_PLACEHOLDER_CLASS = "h-7 w-1/2 rounded";

/**
 * A virtual singer card's support unit: a smaller `UnitIconBadge` on the lower
 * inline-end corner of the unit's badge, inside a `relative inline-flex` wrapper,
 * ringed in the card surface colour.
 * `absolute!` because the badge's own `relative` comes later in the generated CSS.
 */
export const CARD_LIST_SUPPORT_UNIT_BADGE_CLASS =
  "absolute! -bottom-1 -end-3 scale-75 shadow-sm ring-1 ring-(--archive-surface-raised)";
