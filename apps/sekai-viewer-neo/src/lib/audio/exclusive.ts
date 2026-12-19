// One sound at a time across the site: the player, a song's preview and a story line's voice
// each claim the speaker as they start, which stops whichever held it.

type Owner = { readonly stop: () => void };

let holder: Owner | null = null;

/** `owner` starts playing: the one playing before it stops. */
export const claimAudio = (owner: Owner): void => {
  if (holder !== null && holder !== owner) holder.stop();
  holder = owner;
};

/** `owner` stopped on its own. */
export const releaseAudio = (owner: Owner): void => {
  if (holder === owner) holder = null;
};
