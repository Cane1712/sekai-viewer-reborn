import type { Snippet } from "svelte";
import type { HTMLAnchorAttributes } from "svelte/elements";

/** One landscape card artwork (`member_small`), with an optional fallback source. */
export interface CardListTileArt {
  src: string;
  fallbackSrc?: string | null;
}

/**
 * Without `body`, the tile shows the card art and copy from these props. With
 * `body`, the snippet replaces them, so the art, character, unit, and ID props
 * are ignored; the link props and `class` still apply.
 */
export interface CardListTileProps {
  /** Destination of the tile link. */
  href: string;
  /** Accessible name of the link; defaults to the tile text. */
  ariaLabel?: string;
  onclick?: (event: MouseEvent) => void;
  onkeydown?: (event: KeyboardEvent) => void;
  /** Extra attributes for the link, such as `aria-haspopup`. */
  linkAttributes?: Omit<HTMLAnchorAttributes, "href" | "class" | "onclick" | "onkeydown">;
  /** Card title (`prefix`). */
  title: string;
  imageAlt: string;
  /** `rarity_1`…`rarity_4` or `rarity_birthday`. */
  rarityType: string | null;
  attr: string | null;
  /** `"done"` marks cards whose only artwork is the trained variant. */
  initialSpecialTrainingStatus?: string | null;
  /** Untrained art; trained-only cards may pass the trained art here too. */
  normalArt: CardListTileArt | null;
  /** Trained art, for trainable (3★/4★) cards. */
  trainedArt: CardListTileArt | null;
  /** Game character id; the round avatar shows only when it is known. */
  characterId: number | null;
  /** Character name, or the caller's fallback label. */
  characterName: string;
  characterAvatarSrc: string | null;
  unit: string | null;
  /** Support unit to show after the unit badge, already limited to Virtual Singer cards. */
  supportUnit?: string | null;
  /** Card ID text, such as `#123`. */
  idText: string;
  /** Extra classes for the card surface. */
  class?: string;
  /**
   * Replaces the landscape art and copy, for other layouts inside the same card
   * surface; the art, character, unit, and ID props are ignored while it is set.
   */
  body?: Snippet;
}
