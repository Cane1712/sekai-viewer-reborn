// Card thumbnails in a grid keep one size everywhere (DESIGN.md › Game content): columns are
// capped, so a wide layer adds columns or leaves room at the row's end instead of stretching
// them past the 128 px art. Phones still fit four across at 375 px.
export const THUMB_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(4rem,4.75rem))] lg:grid-cols-[repeat(auto-fill,minmax(5rem,6rem))]";

// An auto-filled grid counts its columns at the cap (the minmax maximum), so on phones the
// capped grids below would leave a strip empty at the row's end: phones get equal columns that
// fill the width instead, the cap from sm.

/**
 * Item icons (MySekai materials, tools, rewards) with their name under them: four across filling
 * the width on phones, then capped like the card grid, a little wider for the name.
 */
export const ICON_GRID =
  "grid grid-cols-4 sm:grid-cols-[repeat(auto-fill,minmax(4.25rem,5.5rem))] lg:grid-cols-[repeat(auto-fill,minmax(5rem,6.5rem))]";

/** MySekai fixture pictures with their name: three across filling the width on phones, then capped at 8rem. */
export const FIXTURE_GRID =
  "grid grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(6rem,8rem))] lg:grid-cols-[repeat(auto-fill,minmax(6.5rem,8rem))]";

/**
 * Card thumbnails with the card's marks under them (a character's cards): four across filling
 * the width on phones, like the card grid, then wide enough from sm for the three mark buttons
 * under each, capped at the 128 px art.
 */
export const MARKED_THUMB_GRID =
  "grid grid-cols-4 sm:grid-cols-[repeat(auto-fill,minmax(7.5rem,8rem))]";

/** Five across (a ten-pull, a deck), each at most 6rem. */
export const THUMB_ROW_OF_5 = "grid grid-cols-[repeat(5,minmax(0,6rem))]";
