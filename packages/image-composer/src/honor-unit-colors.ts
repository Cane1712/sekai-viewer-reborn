/**
 * The colour of each game character unit (`gameCharacterUnits[].colorCode`, six lower-case hex
 * digits), keyed by `gameCharacterUnitId`: a bonds honor tints each half with its unit's colour
 * (`CharacterUtility.GetCharacterUnitColor`), and a composed bonds honor names its sides by id
 * only, so the colours come from this closed table and the URL space stays bounded. Copied from
 * the JP master data (`sekai-master-db-diff` `gameCharacterUnits.json` at 4eae91a, 2026-10-01;
 * the TW master data at 32247cf has the same 56 entries). Every Virtual Singer unit variant
 * (27–56) has its character's colour, so the art of a Virtual Singer in a partner unit's outfit
 * keeps the colour the honor shows. A new character unit needs a new entry here; until then its
 * honors stay layered.
 */
export const HONOR_BONDS_UNIT_COLORS: Readonly<Record<number, string>> = Object.freeze({
  1: "33aaee",
  2: "ffdd44",
  3: "ee6666",
  4: "bbdd22",
  5: "ffccaa",
  6: "99ccff",
  7: "ffaacc",
  8: "99eedd",
  9: "ff6699",
  10: "00bbdd",
  11: "ff7722",
  12: "0077dd",
  13: "ffbb00",
  14: "ff66bb",
  15: "33dd99",
  16: "bb88ee",
  17: "bb6688",
  18: "8888cc",
  19: "ccaa88",
  20: "ddaacc",
  21: "33ccbb",
  22: "ffcc11",
  23: "ffee11",
  24: "ffbbcc",
  25: "dd4444",
  26: "3366cc",
  27: "33ccbb",
  28: "33ccbb",
  29: "33ccbb",
  30: "33ccbb",
  31: "33ccbb",
  32: "ffcc11",
  33: "ffcc11",
  34: "ffcc11",
  35: "ffcc11",
  36: "ffcc11",
  37: "ffee11",
  38: "ffee11",
  39: "ffee11",
  40: "ffee11",
  41: "ffee11",
  42: "ffbbcc",
  43: "ffbbcc",
  44: "ffbbcc",
  45: "ffbbcc",
  46: "ffbbcc",
  47: "dd4444",
  48: "dd4444",
  49: "dd4444",
  50: "dd4444",
  51: "dd4444",
  52: "3366cc",
  53: "3366cc",
  54: "3366cc",
  55: "3366cc",
  56: "3366cc"
});

/** The colour of a character unit, or null for an id the table does not have. */
export const getHonorBondsUnitColor = (gameCharacterUnitId: number): string | null =>
  Object.hasOwn(HONOR_BONDS_UNIT_COLORS, gameCharacterUnitId)
    ? HONOR_BONDS_UNIT_COLORS[gameCharacterUnitId]!
    : null;
