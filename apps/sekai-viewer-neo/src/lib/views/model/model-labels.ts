// Readable names for a model's motions, expressions and costumes. The game names them by asset:
// a Live2D motion `w-cute11-tilthead` (a pose set "cute 11", the gesture "tilthead"), an expression
// `face_band_smile_07` (the Leo/need face set, "smile 07"), a chibi animation
// `v2_w_cute_joy01_f` (the "cute" set, "joy01", facing front). The viewer groups them by set and
// shows the rest as words.

export type ModelItem = { readonly name: string; readonly label: string };
export type ModelGroup = { readonly key: string; readonly items: readonly ModelItem[] };

/** "tilthead02" as "tilthead 02"; "shakeheadB" stays. */
const spaced = (token: string): string => token.replace(/([a-z])(\d+)$/i, "$1 $2");

/** The set (letters) of a set token such as "cute11", "cool09normal15" or "noromal16". */
const setOf = (token: string): string => /^[a-z]+/.exec(token)?.[0] ?? "";

const words = (tokens: readonly string[]): string =>
  tokens
    .filter((token) => token !== "")
    .map(spaced)
    .join(" ");

/** A Live2D motion's set and gesture. */
export const live2dMotionLabel = (name: string): { group: string; label: string } => {
  const parts = name.split("-");
  if (parts.length >= 3 && /^[a-z]$/.test(parts[0])) {
    const [, set, ...rest] = parts;
    const number = /\d+/.exec(set)?.[0];
    const gesture = words(rest);
    return { group: setOf(set) || set, label: number ? `${gesture} · ${number}` : gesture };
  }
  if (parts.length === 2 && /^[a-z]$/.test(parts[0])) {
    const [set, ...rest] = parts[1].split("_");
    return { group: setOf(set) || set, label: words(rest) || spaced(parts[1]) };
  }
  return { group: "", label: name.replaceAll(/[_-]+/g, " ") };
};

/** Face sets of the units' story costumes. */
const faceSets = new Set(["band", "idol", "street", "wonder", "night"]);

/** A Live2D expression's face set ("" for the common one) and name. */
export const expressionLabel = (name: string): { group: string; label: string } => {
  const parts = name.replace(/^face_/, "").split("_");
  if (parts.length > 1 && faceSets.has(parts[0]))
    return { group: parts[0], label: words(parts.slice(1)) };
  return { group: "", label: words(parts) };
};

const chibiFacing: Readonly<Record<string, string>> = { f: "", b: "↑" };

/** A chibi animation's set and action. */
export const chibiAnimationLabel = (name: string): { group: string; label: string } => {
  const parts = name.replace(/^v2_/, "").split("_");
  const facing = parts.length > 2 ? chibiFacing[parts.at(-1) ?? ""] : undefined;
  const body = facing === undefined ? parts : parts.slice(0, -1);
  if (body.length >= 3 && /^[wmn]$/.test(body[0])) {
    const label = words(body.slice(2));
    return { group: body[1], label: facing ? `${label} ${facing}` : label };
  }
  return { group: "", label: words(body) };
};

/**
 * Items grouped by set, sets and items in the order they first appear. Of items with the same
 * set and name (a chibi's first- and second-generation copy of one pose) the first stays.
 */
export const groupItems = (
  names: readonly string[],
  read: (name: string) => { group: string; label: string }
): ModelGroup[] => {
  const groups = new Map<string, ModelItem[]>();
  for (const name of names) {
    const { group, label } = read(name);
    let items = groups.get(group);
    if (items === undefined) groups.set(group, (items = []));
    const shown = label || name;
    if (!items.some((item) => item.label === shown)) items.push({ name, label: shown });
  }
  return [...groups].map(([key, items]) => ({ key, items }));
};

/** Groups whose set or item names contain `query` (case ignored), with the matching items. */
export const filterGroups = (groups: readonly ModelGroup[], query: string): ModelGroup[] => {
  const wanted = query.trim().toLowerCase();
  if (wanted === "") return [...groups];
  return groups.flatMap((group) => {
    if (group.key.includes(wanted)) return [group];
    const items = group.items.filter(
      (item) => item.label.toLowerCase().includes(wanted) || item.name.includes(wanted)
    );
    return items.length > 0 ? [{ key: group.key, items }] : [];
  });
};

/**
 * What a phone picker shows: the chosen set (the first without one), or with a filter the
 * matching items of every set.
 */
export const pickerGroups = (
  groups: readonly ModelGroup[],
  set: string | undefined,
  query: string
): ModelGroup[] => {
  if (query.trim() !== "") return filterGroups(groups, query);
  const chosen = groups.find((group) => group.key === set) ?? groups[0];
  return chosen ? [chosen] : [];
};

/** Costume words with a UI name (`model.costume.word.<word>`); others are shown as they are. */
export const COSTUME_WORDS = [
  "unit",
  "normal",
  "casual",
  "school",
  "april",
  "culture",
  "cloth",
  "sports",
  "swim",
  "lesson",
  "wedding",
  "parttime",
  "yukata",
  "pajamas",
  "black",
  "fancostume",
  "live",
  "clb"
] as const;
/** Costume words that name a unit's costume (a Virtual Singer's): shown as the unit's name. */
export const UNIT_COSTUME_WORDS: Readonly<Record<string, string>> = {
  band: "leoneed",
  idol: "mmj",
  street: "vbs",
  wonder: "wxs",
  night: "n25"
};
const known = (word: string): boolean =>
  (COSTUME_WORDS as readonly string[]).includes(word) || word in UNIT_COSTUME_WORDS;

/** "bandblack" as [band, black]: a token of two known words run together. */
const splitWords = (letters: string): string[] | null => {
  if (known(letters)) return [letters];
  for (let cut = 2; cut < letters.length - 1; cut += 1) {
    const [head, tail] = [letters.slice(0, cut), letters.slice(cut)];
    if (known(head) && known(tail)) return [head, tail];
  }
  return null;
};

/**
 * A costume's words from its asset name's rest (`costumeLabel`): "school01" is [school, "01"],
 * "april2025 school" [april, "2025"], [school, ""]; "bandblack" [band], [black]. `word` is null
 * for a word without a UI name.
 */
type CostumePart = { readonly word: string | null; readonly raw: string; readonly number: string };
export const costumeParts = (rest: string): CostumePart[] =>
  rest
    .split(" ")
    .filter((token) => token !== "")
    .flatMap((token): CostumePart[] => {
      const match = /^([a-z]+)(\d*)$/.exec(token);
      const words = match ? splitWords(match[1]) : null;
      if (!match || words === null)
        return [{ word: null, raw: match?.[1] ?? token, number: match?.[2] ?? "" }];
      return words.map((word, index) => ({
        word,
        raw: word,
        number: index === words.length - 1 ? match[2] : ""
      }));
    });

// ---- Live2D parameters ----

/** The sets the parameter panel shows, in its order. */
export const PARAMETER_GROUPS = [
  "head",
  "eyes",
  "brows",
  "mouth",
  "face",
  "body",
  "arms",
  "sway",
  "other"
] as const;
export type ParameterGroup = (typeof PARAMETER_GROUPS)[number];

/** Which set a parameter belongs to, by the words its ID starts with (after `Param`). */
const parameterSets: readonly (readonly [ParameterGroup, RegExp])[] = [
  ["head", /^(?:Angle[XYZ]|HeadHang)/],
  ["eyes", /^Eye/],
  ["brows", /^Brow/],
  ["mouth", /^(?:Mouth|Teeth)/],
  ["face", /^(?:Cheek|FaceShadow|Tear|Sweat|Blush)/],
  ["arms", /^(?:Arm|Hand|Finger|Shoulder)/],
  ["body", /^(?:Body|Breath|UpperBody|Bust|Leg|Position|Rotation|Size)/],
  ["sway", /^(?:Hair|Twintail|Skirt|Shirt|Swing|Ribbon)/]
];

const bareParameter = (id: string): string => id.replace(/^Param_?/, "");

export const parameterGroup = (id: string): ParameterGroup =>
  parameterSets.find(([, pattern]) => pattern.test(bareParameter(id)))?.[0] ?? "other";

/** A parameter's name from its ID: `ParamEyeLOpen` → "Eye L Open". */
export const parameterLabel = (id: string): string =>
  bareParameter(id)
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replaceAll("_", " ")
    .trim() || id;

/** Physics chains the editor generates for one mesh: not something to pose by hand. */
const generatedParameter = /_ArtMesh\d*$/;

export type ParameterItem = { readonly id: string; readonly index: number; readonly label: string };

/** The parameters to show, by set, matching `query` (in the label or the ID). */
export const groupParameters = (
  parameters: readonly { readonly id: string }[],
  query: string
): { key: ParameterGroup; items: ParameterItem[] }[] => {
  const needle = query.trim().toLowerCase();
  const sets = new Map<ParameterGroup, ParameterItem[]>();
  parameters.forEach(({ id }, index) => {
    if (generatedParameter.test(id)) return;
    const label = parameterLabel(id);
    if (needle && !label.toLowerCase().includes(needle) && !id.toLowerCase().includes(needle))
      return;
    const key = parameterGroup(id);
    sets.set(key, [...(sets.get(key) ?? []), { id, index, label }]);
  });
  return PARAMETER_GROUPS.flatMap((key) => {
    const items = sets.get(key);
    return items ? [{ key, items }] : [];
  });
};
