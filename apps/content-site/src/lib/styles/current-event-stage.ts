// The home page's current-event stage, shared by `CurrentEventCard` and its loading
// placeholder on the home page so both keep the same geometry. The values are the shared
// stage card's (`stage-card.ts`), which the detail-page heroes use too.
import {
  STAGE_BACKDROP_CLASS,
  STAGE_BOTTOM_SCRIM_CLASS,
  STAGE_CARD_CLASS,
  STAGE_CONTENT_ART_CLASS,
  STAGE_CONTENT_CLASS,
  STAGE_SCRIM_CLASS
} from "./stage-card.js";

/** The stage card itself. */
export const CURRENT_EVENT_STAGE_CLASS = STAGE_CARD_CLASS;

/** The backdrop art: a 224px block above the content on phones, behind it from `md`. */
export const CURRENT_EVENT_BACKDROP_CLASS = STAGE_BACKDROP_CLASS;

/** The start-to-end scrim over the backdrop; it flips in RTL. */
export const CURRENT_EVENT_SCRIM_CLASS = STAGE_SCRIM_CLASS;

/** The bottom scrim from `md`, under the progress row and actions. */
export const CURRENT_EVENT_BOTTOM_SCRIM_CLASS = STAGE_BOTTOM_SCRIM_CLASS;

/** The content column. */
export const CURRENT_EVENT_CONTENT_CLASS = STAGE_CONTENT_CLASS;

/** Added to the content column when the backdrop art is shown. */
export const CURRENT_EVENT_CONTENT_ART_CLASS = STAGE_CONTENT_ART_CLASS;
