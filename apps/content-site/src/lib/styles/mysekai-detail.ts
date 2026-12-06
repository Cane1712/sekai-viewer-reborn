// The costume, furniture, and material detail heroes share one tag chip: a small outlined
// pill for the ID, the rarity, and other plain tags.
export const DETAIL_TAG_CHIP_CLASS =
  "badge badge-sm badge-outline border-(--archive-border-default) font-semibold text-(--archive-text-muted)";

/** The leading tag in the accent colour, such as the genre or the material type. */
export const DETAIL_PRIMARY_TAG_CHIP_CLASS = "badge badge-sm badge-primary font-semibold";

/**
 * A hero image at its natural size, centred in the sunken frame and shrunk only when the
 * frame is smaller: the game ships these thumbnails at 128–152px, so they are never enlarged.
 */
export const DETAIL_HERO_IMAGE_CLASS = "absolute inset-0 m-auto max-h-full max-w-full";
