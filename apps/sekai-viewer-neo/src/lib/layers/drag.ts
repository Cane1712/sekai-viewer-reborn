// Drag-to-dismiss for layers on touch screens: pull the header down far or fast enough and the
// layer closes; anything less springs back. A sheet's body does the same once it is scrolled to
// the top: pulling further down moves the sheet instead of the content.

/** Pulled at least this far (px) closes the layer. */
export const DISMISS_DISTANCE = 120;
/** Released moving down at least this fast (px/ms) closes it, however short the pull. */
export const DISMISS_VELOCITY = 0.5;

/** Resistance above the resting place: the layer follows an upward pull only a little. */
export const dragOffsetFor = (dy: number): number => (dy >= 0 ? dy : -Math.sqrt(-dy) * 2);

/**
 * Whether a touch moving by (dx, dy) over a sheet's body starts pulling the sheet: the body (and
 * anything scrollable under the finger) is at the top, and the touch moves mostly down.
 */
export const pullsSheet = (atTop: boolean, dx: number, dy: number): boolean =>
  atTop && dy > 0 && dy >= Math.abs(dx);

export const shouldDismiss = (dy: number, velocity: number): boolean =>
  dy >= DISMISS_DISTANCE || (dy > 16 && velocity >= DISMISS_VELOCITY);
